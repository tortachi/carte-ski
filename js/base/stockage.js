// @ts-check
/* ================= Stockage =================
 * Petites données (réglages, pistes faites, favoris…) : localStorage, synchrone mais limité à environ 5 Mo.
 * Grosses données (traces GPS jour par jour « tvi3.trk.AAAA-MM-JJ », météo « tvi3.wx ») : IndexedDB, sans
 * cette limite. IndexedDB ne répond qu'en différé : ses données sont lues une fois au démarrage
 * (ouvrirStockage, avant demarrer) et gardées en mémoire ; ensuite, lire est immédiat et chaque écriture part
 * aussitôt vers IndexedDB. Le reste de l'appli ne voit pas la différence : lire/ecrire, lireBrut/ecrireBrut,
 * supprimer et cles marchent pour les deux. Sans IndexedDB (navigateur ancien, mode privé), tout reste dans
 * localStorage, comme avant. */
/** @type {(k: string) => boolean} */
const GROS = k => k.startsWith('tvi3.trk.') || k === 'tvi3.wx' || k === 'tvi3.ouv';
/** @type {Map<string, string>} */
const gros = new Map(); // clé → texte JSON (copie en mémoire de IndexedDB)
/** @type {IDBDatabase | null} */
let idb = null; // base IndexedDB ouverte, ou null
// base fermée par le navigateur (mémoire, autre onglet) : les grosses données restent en mémoire le temps de
// se reconnecter, puis ce qui a changé est réécrit (voir reouvrir)
let enCoupure = false;
/** Base fermée : les grosses données ne sont qu'en mémoire, rien n'est encore enregistré. @type {() => boolean} */
export const baseCoupee = () => enCoupure;
// coupure qui dure (ESSAIS_AVIS essais ratés) : prévenu par surCoupureLongue
let coupureLongue = () => {};
/** @type {(f: () => void) => void} */
export const surCoupureLongue = f => (coupureLongue = f);
const ESSAIS_AVIS = 5;
/** @type {(k: string) => boolean} */
const enIdb = k => GROS(k) && (idb !== null || enCoupure);
// une écriture IndexedDB refusée (mémoire du téléphone pleine) : prévenu par surGrosErreur
let grosErreur = () => {};
/** @type {(f: () => void) => void} */
export const surGrosErreur = f => (grosErreur = f);
/** Réponse d'une requête IndexedDB. @type {<R>(r: IDBRequest<R>) => Promise<R>} */
const attendre = r =>
  new Promise((res, rej) => {
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
const lsCles = () => {
  /** @type {string[]} */
  const out = [];
  try {
    for (let i = 0; i < localStorage.length; i++) out.push(localStorage.key(i));
  } catch (e) {}
  return out;
};
// écritures IndexedDB pas encore terminées (réussies ou refusées)
const enCours = new Set();
/**
 * Attend que tout soit vraiment enregistré, avant d'annoncer un résultat ou de recharger la page : une page qui se ferme
 * plus tôt perd ces écritures. Au plus delai ms, car IndexedDB peut ne jamais répondre sur iPhone.
 * @type {(delai?: number) => Promise<unknown>}
 */
export const ecrituresFinies = (delai = 4000) =>
  Promise.race([Promise.allSettled([...enCours]), new Promise(r => setTimeout(r, delai))]);
/** Clé enregistrée en différé (IndexedDB) ? Sinon l'écriture est immédiate. @type {(k: string) => boolean} */
export const estDifferee = k => enIdb(k);
// une connexion fermée lève une exception immédiate (pas un échec différé) : elle devient une promesse rejetée
/** @type {(k: string, s: string | null) => Promise<unknown>} */
const idbEcrire = (k, s) => {
  try {
    const tx = idb.transaction('kv', 'readwrite');
    if (s === null) tx.objectStore('kv').delete(k);
    else tx.objectStore('kv').put(s, k);
    const fini = new Promise((res, rej) => {
      tx.oncomplete = res;
      tx.onerror = tx.onabort = () => rej(tx.error);
    });
    const oter = () => enCours.delete(fini);
    enCours.add(fini);
    fini.then(oter, oter);
    return fini;
  } catch (e) {
    return Promise.reject(e);
  }
};
// ouvre (et crée au besoin) la base, avec la gestion de sa fermeture par le navigateur
async function ouvrirBase() {
  const o = indexedDB.open('carte-ski', 1);
  o.onupgradeneeded = () => o.result.createObjectStore('kv');
  const base = await attendre(o);
  base.onclose = () => connexionPerdue(base);
  base.onversionchange = () => connexionPerdue(base);
  return base;
}
/** @type {(base: IDBDatabase) => Promise<{ ks: string[], vs: string[] }>} */
const lireToutIdb = async base => {
  const st = base.transaction('kv').objectStore('kv');
  const [ks, vs] = await Promise.all([
    attendre(/** @type {IDBRequest<any[]>} */ (st.getAllKeys())),
    attendre(st.getAll())
  ]);
  return { ks, vs };
};
/** @type {(base: IDBDatabase) => void} */
function connexionPerdue(base) {
  if (idb !== base) return;
  try {
    base.close();
  } catch (e) {}
  idb = null;
  enCoupure = true;
  setTimeout(() => reouvrir(1), 1000);
}
// Après une coupure, ce qui est en mémoire est plus récent que la base : on réécrit ce qui diffère, et on retire
// ce qui a été supprimé entre-temps. Essais de plus en plus espacés, sans jamais
// abandonner (une minute au plus entre deux) : en mémoire seulement, ces données seraient perdues à la fermeture.
/** @type {(essai: number) => Promise<void>} */
async function reouvrir(essai) {
  if (idb) return;
  try {
    const base = await ouvrirBase();
    const { ks, vs } = await lireToutIdb(base);
    idb = base;
    const dansBase = new Map(ks.map((k, i) => [k, vs[i]]));
    for (const [k, v] of gros) if (dansBase.get(k) !== v) await idbEcrire(k, v);
    for (const k of dansBase.keys()) if (!gros.has(k) && GROS(k)) await idbEcrire(k, null);
    enCoupure = false;
  } catch (e) {
    if (idb) {
      try {
        idb.close();
      } catch (err) {}
      idb = null;
    }
    if (essai === ESSAIS_AVIS) coupureLongue();
    setTimeout(() => reouvrir(essai + 1), Math.min(60e3, 5000 * essai));
  }
}
// Trace présente aux deux endroits (IndexedDB muet la dernière fois : la suite est allée dans localStorage) : tous les
// points, une fois chacun, avec la file d'attente, qui ne vaut que pour la trace de localStorage.
/** @type {(k: string, v: string | null) => { cleFile: string, s: string }} */
function reunirTraces(k, v) {
  const cleFile = k.replace('tvi3.trk.', 'tvi3.trkq.'),
    points = (/** @type {any} */ s) => (Array.isArray(s) ? s.filter(p => Array.isArray(p)) : []),
    m = new Map();
  for (const p of [...points(lireJson(gros.get(k))), ...points(lireJson(v)), ...points(lire(cleFile, {}).a)])
    if (!m.has(p[0])) m.set(p[0], p);
  return { cleFile, s: JSON.stringify([...m.values()].sort((a, b) => a[0] - b[0])) };
}
// Donnée de localStorage refusée par IndexedDB : lisible dès maintenant, et la trace reste dans localStorage, réunie au
// prochain lancement. La météo et les ouvertures se retéléchargent.
/** @type {(k: string, r: { cleFile: string, s: string }) => void} */
function garderHorsBase(k, r) {
  grosErreur();
  try {
    if (!k.startsWith('tvi3.trk.')) localStorage.removeItem(k);
    else if (r.cleFile) {
      // points réunis : la file d'attente ne vaut plus que si cette écriture échoue
      localStorage.setItem(k, r.s);
      localStorage.removeItem(r.cleFile);
    }
    gros.set(k, r.s);
  } catch (e) {} // pas de place non plus ici : rien n'est touché
}
// Sur iPhone, IndexedDB peut ne jamais répondre : au-delà de ce délai, l'appli démarre sans lui
const DELAI_IDB = 4000;
/** @returns {Promise<boolean>} false si les grosses données n'ont pas pu être lues à temps */
export async function ouvrirStockage() {
  if (idb) return true;
  try {
    if (typeof indexedDB === 'undefined') return true; // dans le try : certains navigateurs refusent même la question
    const lecture = ouvrirBase().then(async base => ({ base, ...(await lireToutIdb(base)) }));
    /** @type {Promise<null>} */
    const tropTard = new Promise(r => setTimeout(() => r(null), DELAI_IDB));
    const lu = await Promise.race([lecture, tropTard]);
    if (!lu) {
      // réponse tardive : ignorée, ce lancement utilise localStorage (réuni au prochain)
      lecture.then(l => l.base.close()).catch(() => {});
      return false;
    }
    const { base, ks, vs } = lu;
    idb = base;
    ks.forEach((k, i) => gros.set(k, vs[i]));
    // grosses données d'une version précédente, encore dans localStorage : déplacées une fois pour toutes
    for (const k of lsCles())
      if (GROS(k)) {
        const v = localStorage.getItem(k);
        // déjà dans IndexedDB : traces réunies ; météo et ouvertures, celle de localStorage est la plus récente
        const r = gros.has(k) && k.startsWith('tvi3.trk.') ? reunirTraces(k, v) : { cleFile: '', s: v };
        try {
          await idbEcrire(k, r.s);
        } catch (e) {
          garderHorsBase(k, r); // mémoire pleine : la base reste ouverte, sinon ses traces devenaient invisibles
          continue;
        }
        gros.set(k, r.s);
        localStorage.removeItem(k);
        if (r.cleFile) localStorage.removeItem(r.cleFile);
      }
  } catch (e) {
    idb = null; // IndexedDB refusé : on reste sur localStorage
  }
  return true;
}
// texte enregistré sous la clé k, ou null
/** @type {(k: string) => string | null} */
export const lireBrut = k => {
  if (enIdb(k)) return gros.has(k) ? gros.get(k) : null;
  try {
    return localStorage.getItem(k);
  } catch (e) {
    return null;
  }
};
// enregistre le texte s ; false si la mémoire est pleine
/** @type {(k: string, s: string | null) => boolean} */
export const ecrireBrut = (k, s) => {
  if (enIdb(k)) {
    gros.set(k, s); // gardé en mémoire même pendant une coupure : réécrit à la reconnexion
    if (idb) idbEcrire(k, s).catch(() => grosErreur());
    return true;
  }
  try {
    localStorage.setItem(k, s);
    return true;
  } catch (e) {
    return false;
  }
};
/**
 * Comme ecrireBrut, en disant aussi quand le texte est vraiment enregistré : IndexedDB écrit en différé, et peut refuser
 * après coup. fini vaut null si c'est déjà fait (localStorage), sinon une promesse : true enregistré, false refusé.
 * @type {(k: string, s: string) => { ok: boolean, fini: Promise<boolean> | null }}
 */
export const ecrireSuivi = (k, s) => {
  if (!enIdb(k)) return { ok: ecrireBrut(k, s), fini: null };
  gros.set(k, s);
  if (!idb) return { ok: true, fini: Promise.resolve(false) }; // coupure : en mémoire seulement pour l'instant
  return {
    ok: true,
    fini: idbEcrire(k, s).then(
      () => true,
      () => (grosErreur(), false)
    )
  };
};
/** @type {(k: string) => void} */
export const supprimer = k => {
  if (enIdb(k)) {
    gros.delete(k);
    if (idb) idbEcrire(k, null).catch(() => {});
  }
  try {
    localStorage.removeItem(k);
  } catch (e) {}
};
// toutes les clés enregistrées (localStorage et IndexedDB)
/** @type {() => string[]} */
export const cles = () => [...new Set([...lsCles(), ...gros.keys()])];
// place prise par les petites données (localStorage, limité à environ 5 Mo) et par les grosses
/** octets occupés dans localStorage (petites) et IndexedDB (grosses) @type {() => { petites: number, grosses: number }} */
export const placeOccupee = () => {
  let petites = 0,
    grosses = 0;
  for (const k of lsCles()) petites += k.length + (lireBrut(k) || '').length;
  for (const [k, v] of gros) grosses += k.length + (v || '').length;
  return { petites, grosses };
};
/** texte JSON → valeur, ou d si absent ou illisible @type {(s: string | null, d?: any) => any} */
export const lireJson = (s, d = null) => {
  try {
    return JSON.parse(s) ?? d;
  } catch (e) {
    return d;
  }
};
/** valeur JSON enregistrée sous k, ou d si absente ou illisible @type {(k: string, d?: any) => any} */
export const lire = (k, d) => lireJson(lireBrut(k), d);
// une petite donnée (piste faite, favori, réglage) refusée : prévenu par surRefus. Les traces GPS ont leur propre message
let refus = () => {};
/** @type {(f: () => void) => void} */
export const surRefus = f => (refus = f);
/** @type {(k: string, v: any) => boolean} */
export const ecrire = (k, v) => {
  const ok = ecrireBrut(k, JSON.stringify(v));
  if (!ok && !k.startsWith('tvi3.trk')) refus();
  return ok;
};
