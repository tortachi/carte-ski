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
const enIdb = k => idb !== null && GROS(k);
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
const idbEcrire = (k, s) => {
  const tx = idb.transaction('kv', 'readwrite');
  if (s === null) tx.objectStore('kv').delete(k);
  else tx.objectStore('kv').put(s, k);
  return new Promise((res, rej) => {
    tx.oncomplete = res;
    tx.onerror = tx.onabort = () => rej(tx.error);
  });
};
/** @returns {Promise<void>} */
export async function ouvrirStockage() {
  if (idb || typeof indexedDB === 'undefined') return;
  try {
    const o = indexedDB.open('carte-ski', 1);
    o.onupgradeneeded = () => o.result.createObjectStore('kv');
    const base = await attendre(o);
    const st = base.transaction('kv').objectStore('kv');
    const [ks, vs] = await Promise.all([attendre(st.getAllKeys()), attendre(st.getAll())]);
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
/** @type {(k: string, s: string | null) => void} */
export const ecrireBrut = (k, s) => {
  if (enIdb(k)) {
    gros.set(k, s);
    idbEcrire(k, s).catch(() => grosErreur());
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
    idbEcrire(k, null).catch(() => {});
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
/** @type {(k: string, v: any) => void} */
export const ecrire = (k, v) => ecrireBrut(k, JSON.stringify(v));
