/*
 * Petits outils partagés par tous les modules : sélecteur $, échappement HTML (esc),
 * clé de recherche sans accents (key), lecture/écriture du stockage local (load/save),
 * contrôles de format (isHM, isDay), conversions d'heures (toMin, fmt) et de distances (km, dur),
 * heure de la station (nowMin, dayOf, parisTime), journal des erreurs (logErr).
 * Les heures sont manipulées en minutes depuis minuit (540 = 9:00), toujours à l'heure de Paris :
 * horaires des remontées, météo et traces GPS restent justes même si le téléphone est réglé sur un
 * autre fuseau horaire.
 */
/* ================= Outils ================= */
export const $ = s => document.querySelector(s);
// Affichée dans un cadre (iframe) d'un autre site, l'appli se masque et propose de s'ouvrir seule : un site
// piège ne peut pas faire toucher ses boutons à travers un calque transparent. GitHub Pages ne permet pas
// l'en-tête qui l'interdirait (frame-ancestors), ignoré dans la balise CSP de index.html.
if (typeof window !== 'undefined' && window.top !== window.self) {
  document.documentElement.classList.add('framed');
  const p = document.createElement('p'),
    a = p.appendChild(document.createElement('a'));
  p.id = 'framed';
  a.href = location.href;
  a.target = '_top';
  a.textContent = 'Ouvrir la carte';
  document.body.prepend(p);
}
// Site publié (https, ou localhost pour les tests) : service worker, GPS, météo et liens de partage disponibles.
// Ouvert autrement (fichier local, http), l'appli reste consultable mais sans ces fonctions.
export const HOSTED = typeof window !== 'undefined' && window.isSecureContext;
export const GEO = HOSTED && 'geolocation' in navigator;
// la carte (svg) et son groupe déplaçable (vp)
export const svg = typeof document !== 'undefined' ? $('#map') : null,
  vp = typeof document !== 'undefined' ? $('#vp') : null;
export const esc = s =>
  String(s ?? '').replace(
    /[&<>"']/g,
    c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
  );
/* Gabarit HTML sûr par défaut : html`<b>${nom}</b>` échappe chaque valeur insérée (comme esc), sauf :
 *  - un autre gabarit html`…` (déjà sûr), ou un tableau de gabarits (pas besoin de .join('')) ;
 *  - raw('<b>…</b>') : HTML écrit dans le code de l'appli, jamais un texte venant d'ailleurs ;
 *  - null, undefined et false, qui ne donnent rien : ${ok && html`…`}.
 * Le résultat s'affecte directement : el.innerHTML = html`…`. Oublier esc() n'est plus possible ; l'erreur
 * inverse (gabarit écrit en chaîne simple) se voit tout de suite : le HTML s'affiche en texte. */
class SafeHTML {
  constructor(s) {
    this.s = s;
  }
  toString() {
    return this.s;
  }
}
export const raw = s => new SafeHTML(String(s ?? ''));
const htmlPart = v => {
  if (v instanceof SafeHTML) return v.s;
  if (Array.isArray(v)) return v.map(htmlPart).join('');
  if (v === null || v === undefined || v === false) return '';
  return esc(v);
};
export const html = (str, ...vals) => new SafeHTML(str.reduce((a, s, i) => a + htmlPart(vals[i - 1]) + s));
export const key = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
/* ================= Stockage =================
 * Petites données (réglages, pistes faites, favoris…) : localStorage, synchrone mais limité à environ 5 Mo.
 * Grosses données (traces GPS jour par jour « tvi3.trk.AAAA-MM-JJ », météo « tvi3.wx ») : IndexedDB, sans
 * cette limite. IndexedDB ne répond qu'en différé : ses données sont lues une fois au démarrage
 * (ouvrirStockage, avant init) et gardées en mémoire ; ensuite, lire est immédiat et chaque écriture part
 * aussitôt vers IndexedDB. Le reste de l'appli ne voit pas la différence : load/save, lireBrut/ecrireBrut,
 * supprimer et cles marchent pour les deux. Sans IndexedDB (navigateur ancien, mode privé), tout reste dans
 * localStorage, comme avant. */
const GROS = k => k.startsWith('tvi3.trk.') || k === 'tvi3.wx';
const gros = new Map(); // clé → texte JSON (copie en mémoire de IndexedDB)
let idb = null; // base IndexedDB ouverte, ou null
const enIdb = k => idb !== null && GROS(k);
// une écriture IndexedDB refusée (mémoire du téléphone pleine) : prévenu par onGrosErreur
let grosErreur = () => {};
export const onGrosErreur = f => (grosErreur = f);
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
export const lireBrut = k => {
  if (enIdb(k)) return gros.has(k) ? gros.get(k) : null;
  try {
    return localStorage.getItem(k);
  } catch (e) {
    return null;
  }
};
// enregistre le texte s ; false si la mémoire est pleine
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
export const cles = () => [...new Set([...lsCles(), ...gros.keys()])];
// place prise par les petites données (localStorage, limité à environ 5 Mo) et par les grosses
export const placeOccupee = () => {
  let petites = 0,
    grosses = 0;
  for (const k of lsCles()) petites += k.length + (lireBrut(k) || '').length;
  for (const [k, v] of gros) grosses += k.length + (v || '').length;
  return { petites, grosses };
};
export const load = (k, d) => {
  try {
    const v = JSON.parse(lireBrut(k));
    return v ?? d;
  } catch (e) {
    return d;
  }
};
export const save = (k, v) => ecrireBrut(k, JSON.stringify(v));
export const isHM = t => typeof t === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(t);
// une vraie date du calendrier : « 2027-02-30 » est refusée (le navigateur la changerait en 2 mars)
export const isDay = d => {
  if (typeof d !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(d)) return false;
  const t = new Date(d + 'T12:00:00Z');
  return !isNaN(t) && t.toISOString().slice(0, 10) === d;
};
// iPhone ou iPad (un iPad récent se présente comme un Mac, mais il a un écran tactile)
export const IOS =
  typeof navigator !== 'undefined' &&
  (/iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));
// Largeurs calculées (barres de progression) : data-w="42" donne 42 %. Posées par le CSSOM, que la politique de
// sécurité permet, au lieu d'un attribut style écrit dans le HTML, qu'elle refuse (pas de 'unsafe-inline').
export const barW = root =>
  root.querySelectorAll('[data-w]').forEach(e => (e.style.width = Math.max(0, Math.min(100, +e.dataset.w || 0)) + '%'));
// coupe un texte à n caractères sans casser un emoji (String.slice coupe au milieu des paires)
export const cut = (s, n) => [...String(s ?? '')].slice(0, n).join('');
export const arr = v => (Array.isArray(v) ? v : []);
export const obj = v => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
export const pick = (v, ok, d) => (ok.includes(v) ? v : d);
export const toMin = t => {
  const m = /^(\d{1,2}):(\d{2})/.exec(t || '');
  return m ? +m[1] * 60 + +m[2] : null;
};
export const fmt = m => {
  m = Math.round(m);
  return String(Math.floor(m / 60) % 24).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
};
/* ---- Heure de la station (Europe/Paris), quel que soit le fuseau réglé sur le téléphone ---- */
export const TZ = 'Europe/Paris';
const PARIS = new Intl.DateTimeFormat('en-GB', {
  timeZone: TZ,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23'
});
/* Mode essai (Séjour › Mode essai) : l'appli se croit à un autre jour, pour l'essayer avant le séjour.
 * SIM = décalage en millisecondes ajouté à l'horloge du téléphone ; l'heure avance ensuite normalement.
 * Seules la date et l'heure « de la station » sont décalées : les délais (météo vieille d'une heure,
 * dernière sauvegarde…) restent comptés en vrai temps. */
export let SIM = 0;
try {
  const s = JSON.parse(lireBrut('tvi3.sim'));
  if (s && Number.isFinite(s.off)) SIM = s.off;
} catch (e) {}
export const nowT = () => Date.now() + SIM;
// { year, month, day, hour, minute, second } à Paris pour l'instant t (millisecondes)
const parisParts = (t = nowT()) => {
  const o = {};
  for (const p of PARIS.formatToParts(t)) if (p.type !== 'literal') o[p.type] = +p.value;
  return o;
};
// jour « AAAA-MM-JJ » à Paris
export const dayOf = (t = nowT()) => {
  const o = parisParts(t);
  return o.year + '-' + String(o.month).padStart(2, '0') + '-' + String(o.day).padStart(2, '0');
};
// secondes depuis minuit à Paris
export const secOf = (t = nowT()) => {
  const o = parisParts(t);
  return o.hour * 3600 + o.minute * 60 + o.second;
};
export const nowMin = () => Math.floor(secOf() / 60);
// jour « AAAA-MM-JJ » décalé de n jours (calcul sur le calendrier, sans souci de changement d'heure)
export const addDays = (d, n) => {
  const t = new Date(d + 'T12:00:00Z');
  t.setUTCDate(t.getUTCDate() + n);
  return t.toISOString().slice(0, 10);
};
// décalage de l'heure de Paris sur l'heure universelle à l'instant t (millisecondes : 1 h l'hiver, 2 h l'été)
const parisOff = t => {
  const o = parisParts(t);
  return Date.UTC(o.year, o.month - 1, o.day, o.hour, o.minute, o.second) - Math.floor(t / 1000) * 1000;
};
// instant (millisecondes) correspondant au jour d à sec secondes après minuit, heure de Paris.
// Le décalage est relu à l'instant trouvé : pris une seule fois, il était faux d'une heure les nuits de
// changement d'heure (le 28 mars 2027 à 1 h, on trouvait 0 h).
export const parisTime = (d, sec) => {
  const g = Date.parse(d + 'T00:00:00Z') + sec * 1000;
  return g - parisOff(g - parisOff(g));
};
export const km = L => (L >= 1000 ? (L / 1000).toFixed(1).replace('.', ',') + ' km' : Math.round(L / 10) * 10 + ' m');
export const dur = s => {
  const m = Math.round(s / 60);
  return m < 60 ? m + ' min' : Math.floor(m / 60) + ' h ' + String(m % 60).padStart(2, '0');
};

/* ================= Message bref en bas de l'écran ================= */
let toastT = 0;
export function toast(t) {
  let el = $('#toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'toast';
    // lu par VoiceOver sans déplacer le focus
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    el.style.cssText =
      'position:fixed;left:50%;bottom:90px;transform:translateX(-50%);background:#10212c;color:#fff;padding:10px 16px;border-radius:12px;font-weight:600;z-index:30;max-width:90%;text-align:center;box-shadow:0 4px 16px #0005';
    document.body.appendChild(el);
  }
  el.textContent = t;
  el.style.display = 'block';
  clearTimeout(toastT);
  toastT = setTimeout(() => (el.style.display = 'none'), 2600);
}

/* ================= Journal des erreurs =================
 * Sans cela, une erreur dans un bouton passe inaperçue : « rien ne se passe » et on ne saura jamais pourquoi.
 * Chaque erreur est signalée à l'écran et gardée (20 dernières) dans le stockage local ; on la relit dans
 * Séjour › Journal des erreurs. Installé ici, dans un des premiers fichiers chargés, pour tout couvrir. */
export const ERR_KEY = 'tvi3.err';
export let errToastT = 0,
  errBusy = false,
  errShown = () => {}; // remplacé par l'affichage du journal (js/14-donnees.js), via onErrLog
export const onErrLog = f => (errShown = f);
export function logErr(msg, where) {
  // verrou : si l'affichage du journal plantait à son tour, on ne relance pas logErr en boucle
  if (errBusy) return;
  errBusy = true;
  try {
    const a = arr(load(ERR_KEY, []));
    a.push({ t: Date.now(), m: cut(msg || 'Erreur inconnue', 300), w: cut(where || '', 160) });
    save(ERR_KEY, a.slice(-20));
    // un seul message à l'écran toutes les 10 s, même si une erreur se répète en boucle
    if (Date.now() - errToastT > 10000) {
      errToastT = Date.now();
      toast('Un problème est survenu (détail dans Séjour › Journal des erreurs)');
    }
    errShown();
  } catch (e) {
  } finally {
    errBusy = false;
  }
}
if (typeof window !== 'undefined' && window.addEventListener) {
  window.addEventListener('error', e => {
    const f = String(e.filename || '')
      .split('/')
      .pop();
    logErr(e.message, f ? f + ':' + e.lineno : '');
  });
  window.addEventListener('unhandledrejection', e => {
    const r = e.reason;
    // AbortError : partage ou requête annulée volontairement, ce n'est pas une panne
    if (r && r.name === 'AbortError') return;
    logErr(
      r && r.message ? r.message : 'Promesse rejetée : ' + String(r),
      r && r.stack ? String(r.stack).split('\n').slice(0, 2).join(' ') : ''
    );
  });
}

// Fait défiler jusqu'à el seulement le panneau qui le contient : scrollIntoView décalait aussi <main>
// (pourtant sans barre de défilement), ce qui laissait dépasser la fiche du bas et décalait la carte.
// Une section repliée (<details>) visée par un lien est d'abord dépliée.
export function showIn(el, smooth) {
  if (!el) return;
  for (let d = el; d; d = d.parentElement) if (d.tagName === 'DETAILS') d.open = true;
  let p = el.parentElement;
  while (p && !/(auto|scroll)/.test(getComputedStyle(p).overflowY)) p = p.parentElement;
  if (!p) return;
  const top = el.getBoundingClientRect().top - p.getBoundingClientRect().top + p.scrollTop - 8;
  p.scrollTo({ top: Math.max(0, top), behavior: smooth ? 'smooth' : 'auto' });
}
