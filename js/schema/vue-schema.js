// @ts-check
/*
 * Plan schématique (bouton « Plan » de la carte) : ouverture et fermeture, zoom (boutons et pincement),
 * déplacement (défilement natif), étiquettes qui restent lisibles, toucher = fiche, position GPS.
 * Le dessin lui-même est fait une fois, à la première ouverture (dessin-schema.js).
 */
import { signaler } from '../base/evenements.js';
import { noterErreur } from '../base/erreurs.js';
import { $, afficherErreur, avertir, html } from '../base/outils.js';
import { ecrire, lire } from '../base/stockage.js';
import { centreVue } from '../carte/deplacement.js';
import { fermerFiche, ouvrirFiche } from '../carte/panneau.js';
import { altitudeEn, altitudes } from '../carte/relief.js';
import { calqueDe, filtres, MA_POSITION, parId } from '../etat.js';
import { etiquettesVisibles, projeterSchema } from '../logique/schema.js';
import { appliquerEtatPistes } from '../carte/etat-pistes.js';
import { dessinerSchema } from './dessin-schema.js';
import { chargerFondSchema } from './fond-schema.js';

const vue = $('#vsch'),
  zone = $('#schScroll'),
  svg = /** @type {SVGSVGElement} */ ($('#schSvg'));
/** @type {ReturnType<typeof dessinerSchema> | null} */
let dessin = null;
let k = 1; // pixels d'écran par unité du schéma
const FILTRES = ['v', 'b', 'r', 'n', 'f', 'h', 'l', 'pied', 'fond'];
const kMin = () => Math.min(zone.clientWidth / dessin.cadre.l, zone.clientHeight / dessin.cadre.h),
  K_MAX = 4;

// taille du dessin pour le zoom k, en gardant sous le point (px, py) de la zone le même endroit du schéma
/** @type {(nk: number, px?: number, py?: number) => void} */
function zoomer(nk, px = zone.clientWidth / 2, py = zone.clientHeight / 2) {
  // le dessin n'existe pas encore pendant son premier chargement : les boutons + et − ne font rien alors
  if (!dessin) return;
  nk = Math.max(kMin(), Math.min(K_MAX, nk));
  const c = dessin.cadre,
    sx = (zone.scrollLeft + px) / k,
    sy = (zone.scrollTop + py) / k;
  k = nk;
  svg.style.width = c.l * k + 'px';
  svg.style.height = c.h * k + 'px';
  zone.scrollLeft = sx * k - px;
  zone.scrollTop = sy * k - py;
  placerEtiquettes();
}
function placerEtiquettes() {
  const c = dessin.cadre,
    et = dessin.etiquettes.filter(e => !e.el.classList.contains('cache')),
    vu = etiquettesVisibles(
      et.map(e => ({ ...e, x: e.x - c.x, y: e.y - c.y })),
      k
    );
  et.forEach((e, i) => {
    e.el.setAttribute('transform', `translate(${e.x} ${e.y}) scale(${(1 / k).toFixed(4)})`);
    e.el.style.display = vu[i] ? '' : 'none';
  });
  dessin.etiquettes.filter(e => e.el.classList.contains('cache')).forEach(e => (e.el.style.display = 'none'));
}
// calques de la carte : mêmes pistes et remontées masquées que sur la carte 2D
function appliquerFiltres() {
  FILTRES.forEach(f => vue.classList.toggle('hide-' + f, !filtres[f]));
  for (const e of dessin.etiquettes) {
    const id = e.el.dataset.id || '',
      g = id && svg.querySelector(`[data-id="${CSS.escape(id)}"]:not(.se)`),
      it = parId[id],
      f = g && it ? calqueDe(it) : '';
    e.el.classList.toggle('cache', !!f && !filtres[f]);
  }
}
/** @type {() => void} */
function dessinerPosition() {
  const g = svg.querySelector('#schMoi');
  if (!g) return;
  if (!MA_POSITION) return void (g.innerHTML = '');
  const [x, y] = projeterSchema(MA_POSITION.x, MA_POSITION.y, altitudeEn(MA_POSITION.x, MA_POSITION.y));
  g.innerHTML = html`<circle class="sc-moi" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="5" />`;
}
export async function ouvrirSchema() {
  fermerFiche();
  $('#lay').classList.remove('on');
  vue.classList.add('on');
  if (!dessin) {
    $('#msgsch').textContent = 'Dessin du plan…';
    let fond;
    try {
      [, fond] = await Promise.all([altitudes(), chargerFondSchema()]);
    } catch (e) {
      noterErreur('Plan : relief non chargé', 'vue-schema.js', true);
      afficherErreur(
        $('#msgsch'),
        'Le plan n’a pas pu se charger',
        'Vérifiez le réseau, puis réessayez.',
        ouvrirSchema
      );
      return;
    }
    if (!vue.classList.contains('on')) return;
    dessin = dessinerSchema(svg, fond);
    $('#msgsch').textContent = '';
    // au départ : tout le domaine en hauteur, centré sur l'endroit que montrait la carte
    const c = centreVue(),
      [x, y] = projeterSchema(c.x, c.y, altitudeEn(c.x, c.y));
    k = 1;
    zoomer(Math.max(kMin(), zone.clientHeight / dessin.cadre.h), 0, 0);
    zone.scrollLeft = (x - dessin.cadre.x) * k - zone.clientWidth / 2;
    zone.scrollTop = (y - dessin.cadre.y) * k - zone.clientHeight / 2;
    if (!lire('tvi3.tipSch', 0)) {
      ecrire('tvi3.tipSch', 1);
      avertir('Plan dessiné par l’appli : touchez une piste ou une remontée pour sa fiche');
    }
  }
  appliquerFiltres();
  appliquerEtatPistes();
  placerEtiquettes();
  dessinerPosition();
  signaler('schema'); // remontées fermées marquées sur le plan (js/ouvertures/carte-ouvertures.js)
}
function fermerSchema() {
  vue.classList.remove('on');
  fermerFiche();
}
const schemaOuvert = () => vue.classList.contains('on');

// Gestes sur le plan : un doigt déplace (défilement fait ici, pas par le navigateur), deux doigts pincent pour
// zoomer. Le navigateur ne prend rien pour lui (touch-action: none, css/schema.css) : sinon il annulait le pincement
// dès qu'il défilait. À la fin du pincement, vrai zoom (net) ; pendant le geste, simple mise à l'échelle CSS.
/** Position actuelle et de départ de chaque doigt. @type {Map<number, { x: number, y: number, x0: number, y0: number }>} */
const doigts = new Map();
/** Écart de départ, milieu et agrandissement du pincement. @type {{ d0: number, m: number[], s?: number } | null} */
let pince = null;
/** Défilement au doigt en attente d'affichage. @type {{ dx: number, dy: number } | null} */
let pan = null;
let rafPan = 0,
  glisse = false;
function appliquerPan() {
  rafPan = 0;
  if (!pan) return;
  zone.scrollLeft -= pan.dx;
  zone.scrollTop -= pan.dy;
  pan = null;
} // le doigt a bougé : ce n'est pas un toucher (pas de fiche à l'arrivée)
zone.addEventListener('pointerdown', (/** @type {PointerEvent} */ e) => {
  doigts.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY });
  if (doigts.size === 1) glisse = false;
});
zone.addEventListener('pointermove', (/** @type {PointerEvent} */ e) => {
  const d = doigts.get(e.pointerId);
  if (!d || !dessin) return;
  const dx = e.clientX - d.x,
    dy = e.clientY - d.y;
  Object.assign(d, { x: e.clientX, y: e.clientY });
  if (Math.hypot(e.clientX - d.x0, e.clientY - d.y0) > 8) glisse = true;
  if (doigts.size === 1) {
    // un défilement par image (et non par événement du doigt) : plus fluide sur téléphone
    pan = { dx: (pan?.dx || 0) + dx, dy: (pan?.dy || 0) + dy };
    if (!rafPan) rafPan = requestAnimationFrame(appliquerPan);
    return;
  }
  if (doigts.size !== 2) return;
  const [a, b] = [...doigts.values()],
    dist = Math.hypot(a.x - b.x, a.y - b.y),
    r = zone.getBoundingClientRect(),
    m = [(a.x + b.x) / 2 - r.left, (a.y + b.y) / 2 - r.top];
  if (!pince) pince = { d0: dist, m };
  pince.s = dist / pince.d0;
  svg.style.transformOrigin = `${zone.scrollLeft + pince.m[0]}px ${zone.scrollTop + pince.m[1]}px`;
  svg.style.transform = `scale(${pince.s})`;
  glisse = true;
});
/** @type {(e: PointerEvent) => void} */
const fin = e => {
  doigts.delete(e.pointerId);
  if (pince && doigts.size < 2) {
    const { s = 1, m } = pince;
    pince = null;
    svg.style.transform = '';
    zoomer(k * s, m[0], m[1]);
  }
};
['pointerup', 'pointercancel'].forEach(t => zone.addEventListener(t, fin));
svg.addEventListener('click', e => {
  const g = /** @type {Element} */ (e.target).closest('[data-id]');
  if (!g || glisse) return;
  svg.querySelectorAll('.on').forEach(x => x.classList.remove('on'));
  svg
    .querySelectorAll(`[data-id="${CSS.escape(/** @type {any} */ (g).dataset.id)}"]:not(.se)`)
    .forEach(x => x.classList.add('on'));
  ouvrirFiche(/** @type {any} */ (g).dataset.id);
});
// différé à la frame suivante : zoomer modifie la taille du SVG observé (boucle ResizeObserver sous Safari, issue #77)
new ResizeObserver(() => requestAnimationFrame(() => dessin && schemaOuvert() && zoomer(k))).observe(zone);
// Plan schématique : boutons d'ouverture et de zoom (posés une fois par initialiserSchema(), appelée par js/main.js)
export function initialiserSchema() {
  $('#bSch').onclick = ouvrirSchema;
  $('#xsch').onclick = fermerSchema;
  $('#schIn').onclick = () => zoomer(k * 1.6);
  $('#schOut').onclick = () => zoomer(k / 1.6);
}
