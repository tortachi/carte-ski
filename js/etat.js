// @ts-check
/*
 * État global de l'appli :
 * PISTES = pistes, REMONTEES = remontées, POINTS = points (data.json), parId = index par identifiant,
 * faites / favoris / mesPoints = pistes faites, favoris, points perso (stockage local, clés « tvi3.* »),
 * REGLAGES = réglages, MA_POSITION = position GPS actuelle (null si le GPS ne répond plus), DERNIERE_POSITION = la
 * dernière reçue, gardée après une coupure pour le SOS ; DERNIERE_PRECISE = la dernière assez précise pour l'heure de retour,
 * CARTE_X/CARTE_Y/CARTE_LARGEUR/CARTE_HAUTEUR = cadre de la carte.
 * Rempli au démarrage par demarrer (js/demarrage.js). Une variable modifiée depuis un autre fichier passe par sa
 * fonction changerX : un import ne se réaffecte pas.
 */
import { CHEMINS } from './base/chemins.js';
import { POINTS_AJOUTES, projeter, TYPES_POINTS } from './base/constantes.js';
import { $, carteSvg, choisir, estHeure, estJour, nomSur, objet, tableau } from './base/outils.js';
import { corrigerAvecPlan, VILLAGES } from './base/plan-officiel.js';
import { SAISON } from './base/saison.js';
import { ecrire, lire } from './base/stockage.js';
import { ajouterJours, aujourdhui } from './base/temps.js';
import { positionFiable } from './logique/gps.js';
import { RYTHME_MAX, RYTHME_MIN } from './logique/rythme.js';
/* ================= État ================= */
/** Piste ou remontée de data.json, avec tout ce qui sert à la dessiner. @typedef {Record<string, any>} Element */
/** @type {(import('./logique/itineraire.js').Piste & Element)[]} */
export let PISTES = [];
/** @type {(import('./logique/itineraire.js').Remontee & Element)[]} */
export let REMONTEES = [];
/** @type {Record<string, Element>} */
export let parId = {};
/** Points de data.json : lieu, restaurant, service… @type {Element[]} */
export let POINTS = [];
/** Identifiants remplacés : ancien → nouveau. @type {Record<string, string>} */
export let ANCIENNES = {};
/** Position GPS sur la carte : acc = précision en mètres, t = heure de la mesure (ms). @typedef {{ x: number, y: number, lat?: number, lon?: number, acc?: number | null, t: number }} Position */
/** Trajet à refaire si l'on s'en écarte : arrivée, niveau, à skis seulement, heure d'arrivée prévue (minutes), étape de « Ma journée », préférence suivie. @typedef {{ gout?: import('./logique/gouts.js').Gout, dst?: number[], maxr?: number, ski?: boolean, eta?: number, etape?: string }} OptionsGuidage */
/**
 * Guidage en cours (js/gps/guidage.js).
 * @typedef {object} Guidage
 * @property {import('./trajet/etapes.js').Etape[]} steps
 * @property {number[]} P points du trajet [x0, y0, x1, y1…]
 * @property {number[]} cum distance depuis le départ de chaque point, en mètres
 * @property {number[]} sIdx étape de chaque point
 * @property {number[]} tps durée prévue depuis le départ jusqu'à chaque point, en secondes
 * @property {number} [rendu] durée prévue jusqu'à la dernière position utilisable, en secondes
 * @property {number} i point où l'on est rendu
 * @property {number} off positions de suite hors du trajet
 * @property {OptionsGuidage} opt
 * @property {number} total durée totale, en secondes
 * @property {boolean} [busy] nouveau trajet en cours de calcul
 * @property {number} [vu] heure de la dernière position utilisable (ms)
 * @property {ReturnType<typeof setTimeout>} [endT] arrivé : arrêt programmé
 */
/** @type {Position | null} */
export let MA_POSITION = null;
/** @type {Position | null} */
export let DERNIERE_POSITION = null;
/** @type {Position | null} */
export let DERNIERE_PRECISE = null;
/** @type {Guidage | null} */
export let GUIDAGE = null;
/** @type {Record<string, string>} */
export let FAITES_LE = {};
/** Heure du calque « Soleil et neige », en minutes ; null : calque fermé. @type {number | null} */
export let HEURE_SOLEIL = null;
/** @type {HTMLImageElement | null} */
export let imageSoleil3d = null;
/** Réglages de ce téléphone. gout : préférence de trajet ; paceMesure : rythme mesuré d'après les traces ; eco : GPS économe ; glove : mode gants ; voix : guidage à la voix ; from, to : dates du séjour ; ouvLive : ouvertures réelles ; vent : alerte vent ; pause : rappel de pause, en minutes (0 : aucun). @typedef {import('./logique/itineraire.js').Reglages & { home: string, eco?: boolean, glove?: boolean, voix?: boolean, from?: string, to?: string, ouvLive?: boolean, vent?: boolean, gout?: import('./logique/gouts.js').Gout, paceMesure?: boolean, pause?: number }} ReglagesAppli */
/** Pistes faites (identifiants). @type {Set<string>} */
export let faites;
/** @type {Set<string>} */
export let favoris;
/** @type {Element[]} */
export let mesPoints;
/** Calques affichés (1) ou masqués (0). @type {Record<string, number>} */
export let filtres;
/** @type {'plan' | 'ortho'} */
export let fondCarte;
/** @type {ReglagesAppli} */
export let REGLAGES;
// Séjour (dates affichées dans « Aujourd'hui », « Mon séjour » et le planning) et mise en page grand écran
// Sans dates choisies sur ce téléphone (ni dans js/base/saison.js), aSaisir est vrai : les sept jours à partir
// d'aujourd'hui servent en attendant, et l'appli demande les dates (Aujourd'hui, Séjour › Planning)
export const SEJOUR = { from: '', to: '', aSaisir: true };
export function changerSejour() {
  const { du, au } = SAISON.sejour || { du: '', au: '' };
  SEJOUR.from = REGLAGES.from || du || aujourdhui();
  SEJOUR.to = REGLAGES.to || au || ajouterJours(SEJOUR.from, 6);
  SEJOUR.aSaisir = !(REGLAGES.from || du);
  const day = (/** @type {string} */ d) => new Date(d + 'T12:00').toLocaleDateString('fr-FR', { day: 'numeric' }),
    dayMonth = (/** @type {string} */ d) =>
      new Date(d + 'T12:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' }),
    sameMonth = SEJOUR.from.slice(0, 7) === SEJOUR.to.slice(0, 7);
  const el = $('#stayLbl');
  if (!el) return;
  el.textContent = SEJOUR.aSaisir
    ? 'Dates à choisir dans les réglages, plus bas.'
    : `Du ${sameMonth ? day(SEJOUR.from) : dayMonth(SEJOUR.from)} au ${dayMonth(SEJOUR.to)}.`;
}
export const GRAND_ECRAN = matchMedia('(min-width:900px) and (min-height:560px)'),
  PANNEAUX = ['vToday', 'vMe'];
export let PANNEAU = 'vToday';
/** @type {number} */
export let CARTE_X;
/** @type {number} */
export let CARTE_Y;
/** @type {number} */
export let CARTE_LARGEUR;
/** @type {number} */
export let CARTE_HAUTEUR;
/** @type {number} */
export let CENTRE_X;
/** @type {number} */
export let CENTRE_Y;

// Remplit l'état à partir de data.json et du stockage (réglages, pistes faites…), migrations comprises
/** D : contenu de data.json. @type {(D: any) => void} */
export function remplirEtat(D) {
  PISTES = D.pistes;
  REMONTEES = D.lifts;
  POINTS = D.pois;
  ANCIENNES = D.old || {};
  POINTS_AJOUTES.forEach(([id, n, t, lo, la, nt]) => {
    const [x, y] = projeter(lo, la);
    POINTS.push({ id, n, t, x, y, nt, cur: 1 });
  });
  corrigerAvecPlan(PISTES, REMONTEES, POINTS);
  PISTES.forEach((p, i) => (parId[p.id] = { ...p, k: 'p', i }));
  REMONTEES.forEach((l, i) => (parId[l.id] = { ...l, k: 'l', i }));
  POINTS.forEach(o => (parId[o.id] = { ...o, k: 'o' }));
  CHEMINS.forEach(c => (parId[c.id] = { ...c, k: 'c' }));
  // stockage + migration des versions précédentes
  const mig = (/** @type {string[]} */ ids) => {
    /** @type {Set<string>} */
    const out = new Set();
    (ids || []).forEach(i => {
      if (parId[i]) out.add(i);
      else if (ANCIENNES[i]) out.add(ANCIENNES[i]);
    });
    return out;
  };
  const ids = (/** @type {unknown} */ v) => tableau(v).filter(i => typeof i === 'string');
  faites = Array.isArray(lire('tvi3.done', null))
    ? new Set(ids(lire('tvi3.done', [])))
    : mig(ids(lire('tvi2.done', [])));
  const renomme = (/** @type {string} */ i) => (parId[i] ? i : ANCIENNES[i] || i);
  favoris = Array.isArray(lire('tvi3.fav', null))
    ? new Set(ids(lire('tvi3.fav', [])).map(renomme))
    : mig(ids(lire('tvi2.fav', [])));
  mesPoints = nettoyerPoints(lire('tvi3.pois', null) ?? lire('tvi2.pois', []));
  filtres = Object.assign(
    {
      v: 1,
      b: 1,
      r: 1,
      n: 1,
      f: 1,
      h: 1,
      pied: 1,
      fond: 1,
      l: 1,
      lfx: 1,
      bus: 0,
      resto: 1,
      rvil: 1,
      pique: 1,
      vue: 1,
      mine: 1,
      serv: 1,
      vil: 1,
      park: 1
    },
    objet(lire('tvi3.filt', {}))
  );
  fondCarte = lire('tvi3.bg', lire('tvi2.bg', 'plan'));
  if (fondCarte !== 'plan' && fondCarte !== 'ortho') fondCarte = 'plan';
  REGLAGES = Object.assign(
    { home: 'valdaille', pace: 1, wait: 6, link: SAISON.liaisons, close: SAISON.fermeture, lvl: 2 },
    objet(lire('tvi3.set', {}))
  );
  // maison de la saison (js/base/saison.js) : appliquée une seule fois, ensuite c'est le choix du téléphone
  const setHome = objet(lire('tvi3.set', {})).home,
    homeSaison = lire('tvi3.maisonSaison', '');
  if (SAISON.maison && VILLAGES.some(v => v[0] === SAISON.maison) && homeSaison !== SAISON.maison) {
    REGLAGES.home = SAISON.maison;
    ecrire('tvi3.maisonSaison', SAISON.maison);
    ecrire('tvi3.set', REGLAGES); // sinon la maison n'était gardée que jusqu'au démarrage suivant
  } else if (!setHome && homeSaison && VILLAGES.some(v => v[0] === homeSaison)) {
    // téléphone où une ancienne version avait proposé une maison sans l'enregistrer : on la garde
    REGLAGES.home = homeSaison;
    ecrire('tvi3.set', REGLAGES);
  }
  REGLAGES.home = choisir(
    REGLAGES.home,
    VILLAGES.map(v => v[0]),
    'valdaille'
  );
  // rythme choisi, ou mesuré d'après les traces GPS (js/gps/rythme.js)
  REGLAGES.paceMesure = !!REGLAGES.paceMesure && REGLAGES.pace >= RYTHME_MIN && REGLAGES.pace <= RYTHME_MAX;
  if (!REGLAGES.paceMesure) REGLAGES.pace = choisir(+REGLAGES.pace, [0.65, 1, 1.4], 1);
  REGLAGES.gout = choisir(REGLAGES.gout, ['rapide', 'descente', 'remontees', 'soleil', 'noires', 'douces'], 'rapide');
  REGLAGES.pause = choisir(+(REGLAGES.pause || 0), [0, 60, 90, 120], 0);
  REGLAGES.wait = choisir(+REGLAGES.wait, [1, 3, 6, 10], 6);
  REGLAGES.lvl = choisir(+REGLAGES.lvl, [1, 2, 3], 2);
  REGLAGES.mode = choisir(REGLAGES.mode, ['ski', 'fond', 'pieton'], 'ski');
  if (!estHeure(REGLAGES.link)) REGLAGES.link = SAISON.liaisons;
  if (!estHeure(REGLAGES.close)) REGLAGES.close = SAISON.fermeture;
  REGLAGES.tard = choisir(+REGLAGES.tard, [0, 15, 30, 45, 60], 0);
  // Dates du séjour choisies dans les réglages (sinon celles de js/base/saison.js)
  if (!estJour(REGLAGES.from) || !estJour(REGLAGES.to) || REGLAGES.to < REGLAGES.from) {
    delete REGLAGES.from;
    delete REGLAGES.to;
  }
  changerSejour();
  REGLAGES.eco = !!REGLAGES.eco;
  REGLAGES.glove = !!REGLAGES.glove;
  // ouvertures réelles des remontées et alerte vent : actives sauf si décochées dans les réglages
  REGLAGES.ouvLive = REGLAGES.ouvLive !== false;
  REGLAGES.vent = REGLAGES.vent !== false;
  enregistrerChoix();
  let a = 1e9,
    b = 1e9,
    c = -1e9,
    d = -1e9;
  PISTES.forEach(p =>
    p.s.forEach((/** @type {number[]} */ s) => {
      for (let i = 0; i < s.length; i += 2) {
        a = Math.min(a, s[i]);
        c = Math.max(c, s[i]);
        b = Math.min(b, s[i + 1]);
        d = Math.max(d, s[i + 1]);
      }
    })
  );
  CARTE_X = a - 40;
  CARTE_Y = b - 40;
  CARTE_LARGEUR = c - a + 80;
  CARTE_HAUTEUR = d - b + 80;
  CENTRE_X = CARTE_X + CARTE_LARGEUR / 2;
  CENTRE_Y = CARTE_Y + CARTE_HAUTEUR / 2;
  carteSvg.setAttribute('viewBox', `${CARTE_X} ${CARTE_Y} ${CARTE_LARGEUR} ${CARTE_HAUTEUR}`);
}
/** @type {(v: unknown) => Element[]} */
export const nettoyerPoints = v =>
  tableau(v)
    .filter(m => m && typeof m.id === 'string' && isFinite(m.x) && isFinite(m.y))
    .map(m => ({ ...m, n: nomSur(m.n, 40, 'Point'), t: TYPES_POINTS[m.t] ? m.t : 'rdv', x: +m.x, y: +m.y }));
// pistes faites, jour par jour : { id: 'AAAA-MM-JJ' } ; une date abîmée (sauvegarde modifiée) est ignorée
/** @type {() => Record<string, string>} */
export const lireFaitesLe = () => {
  const m = objet(lire('tvi3.doneAt', {}));
  for (const k2 in m) if (!estJour(m[k2])) delete m[k2];
  return m;
};
export const enregistrerChoix = () => {
  ecrire('tvi3.done', [...faites]);
  ecrire('tvi3.fav', [...favoris]);
  ecrire('tvi3.pois', mesPoints);
};

// modifiées depuis d'autres fichiers (un import ne peut pas être réaffecté)
/** @type {(v: Record<string, string>) => void} */
export const changerFAITES_LE = v => (FAITES_LE = v);
/** @type {(v: Guidage | null) => void} */
export const changerGUIDAGE = v => (GUIDAGE = v);
/** @type {(v: Position | null) => void} */
export const changerMA_POSITION = v => {
  if (v) DERNIERE_POSITION = v;
  if (positionFiable(v)) DERNIERE_PRECISE = v;
  return (MA_POSITION = v);
};
// position d'avant un rechargement de la page (gps/suivi.js)
/** @type {(v: Position) => void} */
export const reprendrePosition = v => {
  if (!DERNIERE_POSITION) DERNIERE_POSITION = v;
  if (!DERNIERE_PRECISE && positionFiable(v)) DERNIERE_PRECISE = v;
};
/** @type {(v: string) => void} */
export const changerPANNEAU = v => (PANNEAU = v);
/** @type {(v: number | null) => void} */
export const changerHEURE_SOLEIL = v => (HEURE_SOLEIL = v);
/** @type {(v: 'plan' | 'ortho') => void} */
export const changerFondCarte = v => (fondCarte = v);
/** @type {(v: Set<string>) => void} */
export const changerFaites = v => (faites = v);
/** @type {(v: Set<string>) => void} */
export const changerFavoris = v => (favoris = v);
/** @type {(v: Element[]) => void} */
export const changerMesPoints = v => (mesPoints = v);
/** @type {(v: HTMLImageElement | null) => void} */
export const changerImageSoleil3d = v => (imageSoleil3d = v);
/** @type {(n: string) => number} */
export function remonteeParNom(n) {
  return REMONTEES.findIndex(l => l.n === n);
}
// calque (menu « Calques ») d'une piste, d'une remontée ou d'un itinéraire
/** @type {(it: Element) => string} */
export function calqueDe(it) {
  if (it.k === 'l') return 'l';
  return it.k === 'c' ? it.t : it.c;
}
/** @type {(id: string) => Element | undefined} */
export const trouverElement = id =>
  parId[id] ||
  (() => {
    const m = mesPoints.find(m => m.id === id);
    return m && { ...m, k: 'o', own: 1 };
  })();
// vue 3D ouverte (objet de commande créé par monter3d, js/vue3d/vue-3d.js), ou null
/** @type {any} */
export let VUE_3D = null;
/** @type {(v: any) => void} */
export const changerVUE_3D = v => (VUE_3D = v);
// idée de journée proposée en tête de l'écran « Aujourd'hui » (retirée de la liste des idées)
// vrai quand l'appli a été ouverte par un lien de rendez-vous (voir aujourdhui/rendez-vous.js)
export let RENDEZ_VOUS_RECU = false;
/** @type {(v: boolean) => void} */
export const changerRENDEZ_VOUS_RECU = v => (RENDEZ_VOUS_RECU = v);
