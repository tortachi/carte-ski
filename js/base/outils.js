/*
 * Petits outils partagés : sélecteur $, gabarit HTML sûr (html, brut, echapper), clé de recherche sans accents
 * (cle), contrôles de format (estHeure, estJour), conversions d'heures (enMinutes, heureTexte) et de distances (km, dureeTexte), message
 * bref (avertir), défilement (faireDefilerVers). Les heures sont en minutes depuis minuit (540 = 9 h).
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
export const EN_LIGNE_HTTPS = typeof window !== 'undefined' && window.isSecureContext;
export const GPS_DISPONIBLE = EN_LIGNE_HTTPS && 'geolocation' in navigator;
// la carte (carteSvg) et son groupe déplaçable (calqueCarte)
export const carteSvg = typeof document !== 'undefined' ? $('#map') : null,
  calqueCarte = typeof document !== 'undefined' ? $('#vp') : null;
export const echapper = s =>
  String(s ?? '').replace(
    /[&<>"']/g,
    c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
  );
/* Gabarit HTML sûr par défaut : html`<b>${nom}</b>` échappe chaque valeur insérée (comme echapper), sauf :
 *  - un autre gabarit html`…` (déjà sûr), ou un tableau de gabarits (pas besoin de .join('')) ;
 *  - brut('<b>…</b>') : HTML écrit dans le code de l'appli, jamais un texte venant d'ailleurs ;
 *  - null, undefined et false, qui ne donnent rien : ${ok && html`…`}.
 * Le résultat s'affecte directement : el.innerHTML = html`…`. Oublier echapper() n'est plus possible ; l'erreur
 * inverse (gabarit écrit en chaîne simple) se voit tout de suite : le HTML s'affiche en texte. */
class SafeHTML {
  constructor(s) {
    this.s = s;
  }
  toString() {
    return this.s;
  }
}
export const brut = s => new SafeHTML(String(s ?? ''));
const morceauHtml = v => {
  if (v instanceof SafeHTML) return v.s;
  if (Array.isArray(v)) return v.map(morceauHtml).join('');
  if (v === null || v === undefined || v === false) return '';
  return echapper(v);
};
export const html = (str, ...vals) => new SafeHTML(str.reduce((a, s, i) => a + morceauHtml(vals[i - 1]) + s));
export const cle = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
export const estHeure = t => typeof t === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(t);
// une vraie date du calendrier : « 2027-02-30 » est refusée (le navigateur la changerait en 2 mars)
export const estJour = d => {
  if (typeof d !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(d)) return false;
  const t = new Date(d + 'T12:00:00Z');
  return !isNaN(t) && t.toISOString().slice(0, 10) === d;
};
// iPhone ou iPad (un iPad récent se présente comme un Mac, mais il a un écran tactile)
export const EST_IOS =
  typeof navigator !== 'undefined' &&
  (/iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));
// Largeurs calculées (barres de progression) : data-w="42" donne 42 %. Posées par le CSSOM, que la politique de
// sécurité permet, au lieu d'un attribut style écrit dans le HTML, qu'elle refuse (pas de 'unsafe-inline').
export const largeurBarres = root =>
  root.querySelectorAll('[data-w]').forEach(e => (e.style.width = Math.max(0, Math.min(100, +e.dataset.w || 0)) + '%'));
// coupe un texte à n caractères sans casser un emoji (String.slice coupe au milieu des paires)
export const couper = (s, n) => [...String(s ?? '')].slice(0, n).join('');
export const tableau = v => (Array.isArray(v) ? v : []);
export const objet = v => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
export const choisir = (v, ok, d) => (ok.includes(v) ? v : d);
export const enMinutes = t => {
  const m = /^(\d{1,2}):(\d{2})/.exec(t || '');
  return m ? +m[1] * 60 + +m[2] : null;
};
export const heureTexte = m => {
  m = Math.round(m);
  return String(Math.floor(m / 60) % 24).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
};
export const distanceTexte = L =>
  L >= 1000 ? (L / 1000).toFixed(1).replace('.', ',') + ' km' : Math.round(L / 10) * 10 + ' m';
export const dureeTexte = s => {
  const m = Math.round(s / 60);
  return m < 60 ? m + ' min' : Math.floor(m / 60) + ' h ' + String(m % 60).padStart(2, '0');
};

/* ================= Message bref en bas de l'écran ================= */
let minuterieAvis = 0;
export function avertir(t) {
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
  clearTimeout(minuterieAvis);
  minuterieAvis = setTimeout(() => (el.style.display = 'none'), 2600);
}

// Fait défiler jusqu'à el seulement le panneau qui le contient : scrollIntoView décalait aussi <main>
// (pourtant sans barre de défilement), ce qui laissait dépasser la fiche du bas et décalait la carte.
// Une section repliée (<details>) visée par un lien est d'abord dépliée.
export function faireDefilerVers(el, smooth) {
  if (!el) return;
  for (let d = el; d; d = d.parentElement) if (d.tagName === 'DETAILS') d.open = true;
  let p = el.parentElement;
  while (p && !/(auto|scroll)/.test(getComputedStyle(p).overflowY)) p = p.parentElement;
  if (!p) return;
  const top = el.getBoundingClientRect().top - p.getBoundingClientRect().top + p.scrollTop - 8;
  p.scrollTo({ top: Math.max(0, top), behavior: smooth ? 'smooth' : 'auto' });
}
