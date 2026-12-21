// @ts-check
/* ================= Stockage =================
 * Petites données (réglages, pistes faites, favoris…) : localStorage, synchrone mais limité à environ 5 Mo.
 * Grosses données (traces GPS jour par jour « tvi3.trk.AAAA-MM-JJ », météo « tvi3.wx ») : IndexedDB, sans
 * cette limite. IndexedDB ne répond qu'en différé : ses données sont lues une fois au démarrage
 * (ouvrirStockage, avant demarrer) et gardées en mémoire ; ensuite, lire est immédiat et chaque écriture part
 * aussitôt vers IndexedDB. Le reste de l'appli ne voit pas la différence : lire/ecrire, lireBrut/ecrireBrut,
 * supprimer et cles marchent pour les deux. Sans IndexedDB (navigateur ancien, mode privé), tout reste dans
 * localStorage, comme avant. */
const GROS = k => k.startsWith('tvi3.trk.') || k === 'tvi3.wx' || k === 'tvi3.ouv';
const gros = new Map(); // clé → texte JSON (copie en mémoire de IndexedDB)
let idb = null; // base IndexedDB ouverte, ou null
// base fermée par le navigateur (mémoire, autre onglet) : les grosses données restent en mémoire le temps de
// se reconnecter, puis ce qui a changé est réécrit (voir reouvrir)
let enCoupure = false;
const enIdb = k => GROS(k) && (idb !== null || enCoupure);
// une écriture IndexedDB refusée (mémoire du téléphone pleine) : prévenu par surGrosErreur
let grosErreur = () => {};
/** @type {(f: () => void) => void} */
export const surGrosErreur = f => (grosErreur = f);
const attendre = r =>
  new Promise((res, rej) => {
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
const lsCles = () => {
  const out = [];
  try {
    for (let i = 0; i < localStorage.length; i++) out.push(localStorage.key(i));
  } catch (e) {}
  return out;
};
// une connexion fermée lève une exception immédiate (pas un échec différé) : elle devient une promesse rejetée
const idbEcrire = (k, s) => {
  try {
    const tx = idb.transaction('kv', 'readwrite');
    if (s === null) tx.objectStore('kv').delete(k);
    else tx.objectStore('kv').put(s, k);
    return new Promise((res, rej) => {
      tx.oncomplete = res;
      tx.onerror = tx.onabort = () => rej(tx.error);
    });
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
const lireToutIdb = async base => {
  const st = base.transaction('kv').objectStore('kv');
  const [ks, vs] = await Promise.all([attendre(st.getAllKeys()), attendre(st.getAll())]);
  return { ks, vs };
};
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
// ce qui a été supprimé entre-temps. Cinq essais au plus, espacés ; sinon les données restent en mémoire.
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
    if (essai < 5) setTimeout(() => reouvrir(essai + 1), 5000 * essai);
  }
}
/** @returns {Promise<void>} */
export async function ouvrirStockage() {
  if (idb || typeof indexedDB === 'undefined') return;
  try {
    const base = await ouvrirBase();
    const { ks, vs } = await lireToutIdb(base);
    idb = base;
    ks.forEach((k, i) => gros.set(k, vs[i]));
    // grosses données d'une version précédente, encore dans localStorage : déplacées une fois pour toutes
    for (const k of lsCles())
      if (GROS(k)) {
        const v = localStorage.getItem(k);
        if (!gros.has(k)) {
          await idbEcrire(k, v);
          gros.set(k, v);
        }
        localStorage.removeItem(k);
      }
  } catch (e) {
    idb = null; // IndexedDB refusé : on reste sur localStorage
  }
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
/** @type {(k: string, v: any) => boolean} */
export const ecrire = (k, v) => ecrireBrut(k, JSON.stringify(v));
