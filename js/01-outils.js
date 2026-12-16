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
const $ = s => document.querySelector(s);
const esc = s =>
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
const raw = s => new SafeHTML(String(s ?? ''));
const htmlPart = v =>
  v instanceof SafeHTML
    ? v.s
    : Array.isArray(v)
      ? v.map(htmlPart).join('')
      : v === null || v === undefined || v === false
        ? ''
        : esc(v);
const html = (str, ...vals) => new SafeHTML(str.reduce((a, s, i) => a + htmlPart(vals[i - 1]) + s));
const key = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const load = (k, d) => {
  try {
    const v = JSON.parse(localStorage.getItem(k));
    return v ?? d;
  } catch (e) {
    return d;
  }
};
const save = (k, v) => {
  try {
    localStorage.setItem(k, JSON.stringify(v));
    return true;
  } catch (e) {
    return false;
  }
};
const isHM = t => typeof t === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(t);
// une vraie date du calendrier : « 2027-02-30 » est refusée (le navigateur la changerait en 2 mars)
const isDay = d => {
  if (typeof d !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(d)) return false;
  const t = new Date(d + 'T12:00:00Z');
  return !isNaN(t) && t.toISOString().slice(0, 10) === d;
};
// iPhone ou iPad (un iPad récent se présente comme un Mac, mais il a un écran tactile)
const IOS =
  typeof navigator !== 'undefined' &&
  (/iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));
// Largeurs calculées (barres de progression) : data-w="42" donne 42 %. Posées par le CSSOM, que la politique de
// sécurité permet, au lieu d'un attribut style écrit dans le HTML, qu'elle refuse (pas de 'unsafe-inline').
const barW = root =>
  root.querySelectorAll('[data-w]').forEach(e => (e.style.width = Math.max(0, Math.min(100, +e.dataset.w || 0)) + '%'));
// coupe un texte à n caractères sans casser un emoji (String.slice coupe au milieu des paires)
const cut = (s, n) => [...String(s ?? '')].slice(0, n).join('');
const arr = v => (Array.isArray(v) ? v : []);
const obj = v => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
const pick = (v, ok, d) => (ok.includes(v) ? v : d);
const toMin = t => {
  const m = /^(\d{1,2}):(\d{2})/.exec(t || '');
  return m ? +m[1] * 60 + +m[2] : null;
};
const fmt = m => {
  m = Math.round(m);
  return String(Math.floor(m / 60) % 24).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
};
/* ---- Heure de la station (Europe/Paris), quel que soit le fuseau réglé sur le téléphone ---- */
const TZ = 'Europe/Paris';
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
let SIM = 0;
try {
  const s = JSON.parse(localStorage.getItem('tvi3.sim'));
  if (s && Number.isFinite(s.off)) SIM = s.off;
} catch (e) {}
const nowT = () => Date.now() + SIM;
// { year, month, day, hour, minute, second } à Paris pour l'instant t (millisecondes)
const parisParts = (t = nowT()) => {
  const o = {};
  for (const p of PARIS.formatToParts(t)) if (p.type !== 'literal') o[p.type] = +p.value;
  return o;
};
// jour « AAAA-MM-JJ » à Paris
const dayOf = (t = nowT()) => {
  const o = parisParts(t);
  return o.year + '-' + String(o.month).padStart(2, '0') + '-' + String(o.day).padStart(2, '0');
};
// secondes depuis minuit à Paris
const secOf = (t = nowT()) => {
  const o = parisParts(t);
  return o.hour * 3600 + o.minute * 60 + o.second;
};
const nowMin = () => Math.floor(secOf() / 60);
// jour « AAAA-MM-JJ » décalé de n jours (calcul sur le calendrier, sans souci de changement d'heure)
const addDays = (d, n) => {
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
const parisTime = (d, sec) => {
  const g = Date.parse(d + 'T00:00:00Z') + sec * 1000;
  return g - parisOff(g - parisOff(g));
};
const depDefault = () => {
  const m = nowMin();
  return m < OPEN || m > DEP_MAX ? 540 : m;
};
const km = L => (L >= 1000 ? (L / 1000).toFixed(1).replace('.', ',') + ' km' : Math.round(L / 10) * 10 + ' m');
const dur = s => {
  const m = Math.round(s / 60);
  return m < 60 ? m + ' min' : Math.floor(m / 60) + ' h ' + String(m % 60).padStart(2, '0');
};

/* ================= Journal des erreurs =================
 * Sans cela, une erreur dans un bouton passe inaperçue : « rien ne se passe » et on ne saura jamais pourquoi.
 * Chaque erreur est signalée à l'écran et gardée (20 dernières) dans le stockage local ; on la relit dans
 * Séjour › Journal des erreurs. Installé ici, dans un des premiers fichiers chargés, pour tout couvrir. */
const ERR_KEY = 'tvi3.err';
let errToastT = 0,
  errBusy = false;
function logErr(msg, where) {
  // verrou : si l'affichage du journal plantait à son tour, on ne relance pas logErr en boucle
  if (errBusy) return;
  errBusy = true;
  try {
    const a = arr(load(ERR_KEY, []));
    a.push({ t: Date.now(), m: cut(msg || 'Erreur inconnue', 300), w: cut(where || '', 160) });
    save(ERR_KEY, a.slice(-20));
    // un seul message à l'écran toutes les 10 s, même si une erreur se répète en boucle
    if (typeof toast === 'function' && Date.now() - errToastT > 10000) {
      errToastT = Date.now();
      toast('Un problème est survenu (détail dans Séjour › Journal des erreurs)');
    }
    if (typeof errRender === 'function') errRender();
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
function showIn(el, smooth) {
  if (!el) return;
  for (let d = el; d; d = d.parentElement) if (d.tagName === 'DETAILS') d.open = true;
  let p = el.parentElement;
  while (p && !/(auto|scroll)/.test(getComputedStyle(p).overflowY)) p = p.parentElement;
  if (!p) return;
  const top = el.getBoundingClientRect().top - p.getBoundingClientRect().top + p.scrollTop - 8;
  p.scrollTo({ top: Math.max(0, top), behavior: smooth ? 'smooth' : 'auto' });
}
