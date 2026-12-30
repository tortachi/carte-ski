// @ts-check
/*
 * Petits outils partagés : sélecteur $, gabarit HTML sûr (html, brut, echapper), clé de recherche sans accents
 * (cle), contrôles de format (estHeure, estJour), conversions d'heures (enMinutes, heureTexte) et de distances (km, dureeTexte), message
 * bref (avertir), défilement (faireDefilerVers). Les heures sont en minutes depuis minuit (540 = 9 h).
 */
/* ================= Outils ================= */
/** Premier élément qui correspond au sélecteur CSS (any : chaque appelant sait ce qu'il cherche) @type {(s: string) => any} */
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
/** @type {(s: unknown) => string} */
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
  /** @param {string} s */
  constructor(s) {
    this.s = s;
  }
  toString() {
    return this.s;
  }
}
/** @type {(s: unknown) => string} */
export const brut = s => /** @type {any} */ (new SafeHTML(String(s ?? '')));
/** @type {(v: unknown) => string} */
const morceauHtml = v => {
  if (v instanceof SafeHTML) return v.s;
  if (Array.isArray(v)) return v.map(morceauHtml).join('');
  if (v === null || v === undefined || v === false) return '';
  return echapper(v);
};
/** @type {(str: TemplateStringsArray, ...vals: unknown[]) => string} */
export const html = (str, ...vals) =>
  /** @type {any} */ (new SafeHTML(str.reduce((a, s, i) => a + morceauHtml(vals[i - 1]) + s)));
// deux rectangles [x0, y0, x1, y1] se recouvrent-ils ? (étiquettes qui ne doivent pas se marcher dessus)
/** @type {(a: number[], b: number[]) => boolean} */
export const chevauche = (a, b) => !(a[2] < b[0] || a[0] > b[2] || a[3] < b[1] || a[1] > b[3]);
// clé de recherche : sans accents, en minuscules (« Tovière » → « toviere »)
/** @type {(s: unknown) => string} */
export const cle = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
/** « HH:MM » valide ? @type {(t: unknown) => boolean} */
export const estHeure = t => typeof t === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(t);
// une vraie date du calendrier : « 2027-02-30 » est refusée (le navigateur la changerait en 2 mars)
/** @type {(d: unknown) => boolean} */
export const estJour = d => {
  if (typeof d !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(d)) return false;
  const t = new Date(d + 'T12:00:00Z');
  return !isNaN(t.getTime()) && t.toISOString().slice(0, 10) === d;
};
// iPhone ou iPad (un iPad récent se présente comme un Mac, mais il a un écran tactile)
export const EST_IOS =
  typeof navigator !== 'undefined' &&
  (/iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));
/** Ouverte depuis l'écran d'accueil, pas dans le navigateur. @type {() => boolean} */
export const installee = () =>
  !!(/** @type {any} */ (navigator).standalone) || matchMedia('(display-mode: standalone)').matches;
// Largeurs calculées (barres de progression) : data-w="42" donne 42 %. Posées par le CSSOM, que la politique de
// sécurité permet, au lieu d'un attribut style écrit dans le HTML, qu'elle refuse (pas de 'unsafe-inline').
/** @type {(root: ParentNode) => void} */
export const largeurBarres = root =>
  /** @type {NodeListOf<HTMLElement>} */ (root.querySelectorAll('[data-w]')).forEach(
    e => (e.style.width = Math.max(0, Math.min(100, +e.dataset.w || 0)) + '%')
  );
// coupe un texte à n caractères sans casser un emoji (String.slice coupe au milieu des paires)
/** @type {(s: unknown, n: number) => string} */
export const couper = (s, n) => [...String(s ?? '')].slice(0, n).join('');
/* Nom saisi ou reçu par un lien (point perso, rendez-vous) : sans caractères de contrôle ni caractères
 * invisibles d'inversion du sens d'écriture (U+202E…), qui peuvent faire lire « Retour pas avant 16:00 »
 * à la place de « … » ; espaces regroupés, longueur limitée, valeur par défaut si rien ne reste.
 * L'échappement HTML reste fait à l'affichage (gabarit html`…`) : ceci n'en dispense pas. */
// caractères de contrôle, invisibles et de sens inversé (retirés des noms)
/** @type {(u: number) => boolean} */
const invisible = u =>
  u < 0x20 ||
  (u >= 0x7f && u <= 0x9f) ||
  (u >= 0x200b && u <= 0x200f) ||
  (u >= 0x202a && u <= 0x202e) ||
  (u >= 0x2066 && u <= 0x2069) ||
  u === 0xfeff;
/** @type {(s: unknown, n: number, defaut: string) => string} */
export const nomSur = (s, n, defaut) =>
  couper(
    String(s ?? '')
      .split('')
      .filter(c => !invisible(c.charCodeAt(0)))
      .join('')
      .replace(/\s+/g, ' ')
      .trim(),
    n
  ).trim() || defaut;
// valeur lue du stockage : un tableau, sinon [] ; un objet, sinon {} ; une des valeurs permises, sinon d
/** @type {(v: unknown) => any[]} */
export const tableau = v => (Array.isArray(v) ? v : []);
/** @type {(v: unknown) => Object<string, any>} */
export const objet = v => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
/** @type {<T>(v: any, ok: T[], d: T) => T} */
export const choisir = (v, ok, d) => (ok.includes(v) ? v : d);
/** « 9:05 » → 545 (minutes depuis minuit), null si ce n'est pas une heure @type {(t: string) => number | null} */
export const enMinutes = t => {
  const m = /^(\d{1,2}):(\d{2})/.exec(t || '');
  return m ? +m[1] * 60 + +m[2] : null;
};
/** 545 → « 09:05 » @type {(m: number) => string} */
export const heureTexte = m => {
  m = Math.round(m);
  return String(Math.floor(m / 60) % 24).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
};
/** mètres → « 850 m », « 1,2 km » @type {(L: number) => string} */
export const distanceTexte = L =>
  L >= 1000 ? (L / 1000).toFixed(1).replace('.', ',') + ' km' : Math.round(L / 10) * 10 + ' m';
/** secondes → « 25 min », « 1 h 05 » @type {(s: number) => string} */
export const dureeTexte = s => {
  const m = Math.round(s / 60);
  return m < 60 ? m + ' min' : Math.floor(m / 60) + ' h ' + String(m % 60).padStart(2, '0');
};

/* ================= États d'une zone : chargement, erreur ================= */
/** Squelette de n lignes grises ; le texte n'est lu que par les lecteurs d'écran @type {(texte: string, n?: number) => string} */
export const squelette = (texte, n = 3) =>
  html`<div class="sk" role="status">
    <span class="vh">${texte}</span>${Array(n).fill(brut('<i class="skl"></i>'))}
  </div>`;
/**
 * Erreur affichée à l'endroit où le résultat était attendu : ce qui s'est passé, quoi faire, et un bouton.
 * @param {HTMLElement} zone
 * @param {string} titre
 * @param {string} texte
 * @param {() => void} relancer
 */
export function afficherErreur(zone, titre, texte, relancer) {
  zone.innerHTML = /** @type {any} */ (
    html`<div class="warn etat" role="alert">
      <b>${titre}</b>
      <p>${texte}</p>
      <button class="btn" type="button">Réessayer</button>
    </div>`
  );
  const b = zone.querySelector('button');
  if (b)
    b.onclick = () => {
      // le bouton disparaît avec l'erreur : le focus reste dans la zone au lieu de repartir en haut de la page
      zone.tabIndex = -1;
      zone.focus({ preventScroll: true });
      relancer();
    };
}
/** Phrase courte lue par les lecteurs d'écran, sans rien afficher @param {string} t */
export function annoncer(t) {
  const el = $('#annonce');
  if (!el) return;
  el.textContent = '';
  setTimeout(() => (el.textContent = t), 50);
}

/* ================= Message bref en bas de l'écran ================= */
let minuterieAvis = 0;
/**
 * Reste affiché le temps de le lire (selon sa longueur), ou jusqu'à ce qu'on le ferme si garder est vrai
 * (message qui demande une action). Mise en forme : #toast dans css/etats.css.
 * @param {string} t
 * @param {boolean} [garder]
 */
export function avertir(t, garder = false) {
  let el = $('#toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'toast';
    // lu par VoiceOver sans déplacer le focus
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    const x = document.createElement('button');
    x.type = 'button';
    x.setAttribute('aria-label', 'Fermer le message');
    x.textContent = '✕';
    x.onclick = () => (el.hidden = true);
    el.append(document.createElement('span'), x);
    document.body.appendChild(el);
  }
  el.firstElementChild.textContent = t;
  el.hidden = false;
  clearTimeout(minuterieAvis);
  // 15 caractères par seconde environ, 4 s au moins
  // tout message se referme seul ; un message à lire (garder) reste un peu plus longtemps
  minuterieAvis = setTimeout(() => (el.hidden = true), garder ? 9000 : Math.max(4000, 1500 + t.length * 65));
}

/**
 * Feuille de partage du téléphone ; à défaut, copie ; à défaut encore, le texte s'affiche.
 * @param {{ title?: string, text: string, url?: string }} contenu
 * @param {string} copie message une fois copié (« Lien copié »)
 */
export async function partager(contenu, copie) {
  try {
    if (navigator.share) return await navigator.share(contenu);
  } catch (e) {
    if (e.name === 'AbortError') return; // partage annulé
  }
  try {
    await navigator.clipboard.writeText([contenu.text, contenu.url].filter(Boolean).join('\n'));
    avertir(copie);
  } catch (e) {
    avertir(contenu.text);
  }
}

// Fait défiler jusqu'à el seulement le panneau qui le contient : scrollIntoView décalait aussi <main>
// (pourtant sans barre de défilement), ce qui laissait dépasser la fiche du bas et décalait la carte.
// Une section repliée (<details>) visée par un lien est d'abord dépliée.
/**
 * @param {Element | null} el
 * @param {boolean} [smooth]
 */
export function faireDefilerVers(el, smooth) {
  if (!el) return;
  for (let d = el; d; d = d.parentElement) if (d instanceof HTMLDetailsElement) d.open = true;
  let p = el.parentElement;
  while (p && !/(auto|scroll)/.test(getComputedStyle(p).overflowY)) p = p.parentElement;
  if (!p) return;
  // scroll-margin-top (css/ecrans.css) : place du sommaire qui reste en haut de Séjour
  const marge = parseFloat(getComputedStyle(el).scrollMarginTop) || 8;
  const top = el.getBoundingClientRect().top - p.getBoundingClientRect().top + p.scrollTop - marge;
  const anime = smooth && !matchMedia('(prefers-reduced-motion: reduce)').matches;
  p.scrollTo({ top: Math.max(0, top), behavior: anime ? 'smooth' : 'auto' });
}
