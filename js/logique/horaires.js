// @ts-check
/*
 * Horaires d'ouverture des restaurants et boutiques (texte OpenStreetMap, format « opening_hours ») : version
 * française lisible, et « ouvert / fermé maintenant ». Seul un sous-ensemble du format est compris (jours Mo-Su,
 * mois Jan-Dec, plages HH:MM-HH:MM, « off »). Un texte hors de ce sous-ensemble (jours fériés PH, saisons…)
 * n'est pas interprété : l'appli affiche le texte d'origine et ne dit ni ouvert ni fermé.
 * Logique pure, sans accès à la page.
 */

const JOURS_IDX = { Mo: 0, Tu: 1, We: 2, Th: 3, Fr: 4, Sa: 5, Su: 6 };
const JOURS_FR = ['lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.', 'dim.'];
const MOIS_IDX = { Jan: 0, Feb: 1, Mar: 2, Apr: 3, May: 4, Jun: 5, Jul: 6, Aug: 7, Sep: 8, Oct: 9, Nov: 10, Dec: 11 };
const MOIS_FR = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];

/**
 * @typedef {object} Regle
 * @property {Set<number> | null} mois mois 0-11 (null = toute l'année)
 * @property {Set<number> | null} jours jours 0-6, lundi = 0 (null = tous)
 * @property {[number, number][] | 'off'} plages [début, fin] en minutes ; fin <= début = jusqu'au lendemain
 */

/**
 * Plage « Mo-Fr » ou « Dec-Apr,Jun » → ensemble d'index ; null si un élément n'est pas compris.
 * @param {string} spec
 * @param {Record<string, number>} table
 * @param {number} n taille du cycle
 */
function ensemble(spec, table, n) {
  /** @type {Set<number>} */
  const out = new Set();
  for (const item of spec.split(',')) {
    const [a, b = a] = item.split('-');
    if (!(a in table) || !(b in table)) return null;
    const fin = table[b];
    let i = table[a];
    for (let k = 0; k < n; k++) {
      out.add(i);
      if (i === fin) break;
      i = (i + 1) % n;
    }
  }
  return out;
}

/** « 07:30 » → minutes ; « 24:00 » accepté. null si le format ne correspond pas. @type {(t: string) => number | null} */
function minutes(t) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(t);
  if (!m) return null;
  const h = Number(m[1]),
    mn = Number(m[2]);
  return h <= 24 && mn < 60 && h * 60 + mn <= 1440 ? h * 60 + mn : null;
}

/** Une règle, par exemple « Mo-Fr 12:00-13:30,18:30-21:30 » ; null si elle n'est pas comprise. @type {(texte: string) => Regle | null} */
function regle(texte) {
  const mots = texte.trim().split(/\s+/);
  const horaires = /** @type {string} */ (mots.pop());
  /** @type {Regle} */
  const r = { mois: null, jours: null, plages: 'off' };
  if (mots.length > 2) return null;
  for (const mot of mots) {
    const premier = mot.split('-')[0];
    if (premier in MOIS_IDX) r.mois = ensemble(mot, MOIS_IDX, 12);
    else r.jours = ensemble(mot, JOURS_IDX, 7);
    if (r.mois === null && premier in MOIS_IDX) return null;
    if (r.jours === null && !(premier in MOIS_IDX)) return null;
  }
  if (horaires === 'off' || horaires === 'closed') return r;
  /** @type {[number, number][]} */
  const plages = [];
  for (const p of horaires.split(',')) {
    const [d, f] = p.split('-');
    const debut = minutes(d),
      fin = minutes(f ?? '');
    if (debut === null || fin === null || f === undefined) return null;
    plages.push([debut, fin]);
  }
  r.plages = plages;
  return r;
}

/**
 * Découpe un texte « opening_hours » en règles ; null si le texte est vide ou n'est pas compris en entier.
 * @param {unknown} texte
 * @returns {Regle[] | null}
 */
export function analyserHoraires(texte) {
  if (typeof texte !== 'string' || !texte.trim()) return null;
  const regles = [];
  for (const morceau of texte.split(';')) {
    const r = regle(morceau);
    if (!r) return null;
    regles.push(r);
  }
  return regles;
}

/** La dernière règle qui vaut pour ce jour (une règle plus loin dans le texte remplace les précédentes). @type {(regles: Regle[], date: Date) => Regle | null} */
function dernierePour(regles, date) {
  const j = (date.getDay() + 6) % 7,
    m = date.getMonth();
  let trouvee = null;
  for (const r of regles) if ((!r.mois || r.mois.has(m)) && (!r.jours || r.jours.has(j))) trouvee = r;
  return trouvee;
}

/**
 * Ouvert ou fermé à cet instant, et l'heure de fermeture de la plage en cours (« 21:30 »).
 * @param {unknown} texte
 * @param {Date} date heure de la station : dateStation() (js/base/temps.js)
 * @returns {{ ouvert: boolean, ferme?: string } | null} null si le texte n'est pas compris
 */
export function etatHoraires(texte, date) {
  const regles = analyserHoraires(texte);
  if (!regles) return null;
  const t = date.getHours() * 60 + date.getMinutes();
  const aujourdhui = dernierePour(regles, date);
  const hier = dernierePour(regles, new Date(date.getFullYear(), date.getMonth(), date.getDate() - 1, 12));
  if (aujourdhui && aujourdhui.plages !== 'off')
    for (const [debut, fin] of aujourdhui.plages) {
      if (fin > debut && debut <= t && t < fin) return { ouvert: true, ferme: heure(fin) };
      if (fin <= debut && t >= debut) return { ouvert: true, ferme: heure(fin) };
    }
  if (hier && hier.plages !== 'off')
    for (const [debut, fin] of hier.plages) if (fin <= debut && t < fin) return { ouvert: true, ferme: heure(fin) };
  return { ouvert: false };
}

/** Minutes depuis minuit (éventuellement > 1440) → « 21:30 ». @type {(m: number) => string} */
function heure(m) {
  const x = m % 1440;
  return String(Math.floor(x / 60)).padStart(2, '0') + ':' + String(x % 60).padStart(2, '0');
}

/**
 * Ensemble d'index sur un cycle (jours ou mois, « déc.–avr. » passe par janvier) : « a–b » si c'est une suite
 * continue, sinon la liste.
 * @param {Set<number>} set
 * @param {number} n taille du cycle
 * @param {string[]} noms
 */
function suiteFr(set, n, noms) {
  const liste = [...set].sort((a, b) => a - b);
  for (let d = 0; d < n; d++) {
    const debut = d;
    if (!set.has(debut) || set.has((debut - 1 + n) % n)) continue; // début d'une suite
    let fin = debut;
    while (set.has((fin + 1) % n) && (fin + 1) % n !== debut) fin = (fin + 1) % n;
    if (liste.length > 1 && set.size === ((fin - debut + n) % n) + 1) return `${noms[debut]}–${noms[fin]}`;
  }
  return liste.map(i => noms[i]).join(', ');
}

/** Jours d'une règle en français : « tous les jours », « lun.–ven. », « lun., sam. ». @type {(set: Set<number> | null) => string} */
function joursFr(set) {
  return !set || set.size === 7 ? 'tous les jours' : suiteFr(set, 7, JOURS_FR);
}

/** Mois d'une règle en français : rien si toute l'année, sinon « (déc.–avr.) ». @type {(set: Set<number> | null) => string} */
function moisFr(set) {
  return !set || set.size === 12 ? '' : ` (${suiteFr(set, 12, MOIS_FR)})`;
}

/**
 * Texte lisible en français : « lun.–ven. 12:00-13:30, 18:30-21:30 ; sam. fermé ».
 * Si le texte n'est pas compris, il est rendu tel quel.
 * @param {string} texte
 * @returns {string}
 */
export function horaireTexte(texte) {
  const regles = analyserHoraires(texte);
  if (!regles) return texte;
  return regles
    .map(r => {
      const quand = joursFr(r.jours) + moisFr(r.mois);
      return r.plages === 'off'
        ? `${quand} fermé`
        : `${quand} ${r.plages.map(([d, f]) => `${heure(d)}-${heure(f)}`).join(', ')}`;
    })
    .join(' ; ');
}
