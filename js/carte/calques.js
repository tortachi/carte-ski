// @ts-check
/*
 * Fenêtre « Calques » : ce qui est affiché sur la carte.
 */
import { $, carteSvg, html } from '../base/outils.js';
import { ecrire } from '../base/stockage.js';
import { changerFondCarte, filtres, fondCarte, VUE_3D } from '../etat.js';
import { desencombrer } from './dessin.js';
import { dessinerFond } from './fonds.js';
import { fermerFiche } from './panneau.js';
/* ================= Calques ================= */
/** @type {[calque: string, nom: string][]} */
const FILTRES_PISTES = [
  ['v', 'Vertes'],
  ['b', 'Bleues'],
  ['r', 'Rouges'],
  ['n', 'Noires'],
  ['f', 'Naturides'],
  ['h', 'Hors-piste']
];
/** @type {[calque: string, nom: string][]} */
const FILTRES_AUTRES = [
  ['pied', 'Itinéraires piétons'],
  ['fond', 'Ski de fond'],
  ['l', 'Remontées'],
  ['lfx', 'Remontées fermées'],
  ['bus', 'Navettes et train violet'],
  ['resto', 'Restos piste'],
  ['rvil', 'Restos village'],
  ['pique', 'Pique-nique'],
  ['vue', 'Points de vue'],
  ['serv', 'WC, secours, infos'],
  ['vil', 'Santé, services, parkings'],
  ['park', 'Snowparks'],
  ['mine', 'Mes points']
];
export function afficherCalques() {
  /** @type {(a: [string, string][]) => string} */
  const ch = a =>
    html`${a.map(([f, n]) => html`<button class="chip" data-f="${f}" aria-pressed="${!!filtres[f]}"><i class="k-${f}"></i>${n}</button>`)}`;
  $('#chP').innerHTML = ch(FILTRES_PISTES);
  $('#chO').innerHTML = ch(FILTRES_AUTRES);
  [...FILTRES_PISTES, ...FILTRES_AUTRES].forEach(([f]) => carteSvg.classList.toggle('hide-' + f, !filtres[f]));
  const lbl = (/** @type {[string, string][]} */ a) =>
    a.some(([f]) => !filtres[f]) ? 'tout afficher' : 'tout masquer';
  document
    .querySelectorAll('#lay [data-grp]')
    .forEach(b => (b.textContent = lbl(/** @type {any} */ (b).dataset.grp === 'P' ? FILTRES_PISTES : FILTRES_AUTRES)));
  if (typeof VUE_3D !== 'undefined' && VUE_3D) VUE_3D.paint();
  const off = [...FILTRES_PISTES, ...FILTRES_AUTRES].filter(([f]) => !filtres[f]).length;
  $('#layBtn').textContent = off ? `Calques · ${off} masqué${off > 1 ? 's' : ''}` : 'Calques';
  desencombrer();
}
// Boutons des calques : posés une fois par initialiserCalques() (appelée par js/main.js)
export function initialiserCalques() {
  $('#layBtn').onclick = () => {
    fermerFiche();
    if ($('#lay').classList.toggle('on')) $('#layX').focus({ preventScroll: true });
  };
  $('#layX').onclick = () => {
    $('#lay').classList.remove('on');
    $('#layBtn').focus();
  };
  $('#lay').addEventListener('click', (/** @type {any} */ e) => {
    const a = e.target.closest('[data-grp]');
    if (a) {
      const L = a.dataset.grp === 'P' ? FILTRES_PISTES : FILTRES_AUTRES;
      const v = L.some(([f]) => !filtres[f]) ? 1 : 0;
      L.forEach(([f]) => (filtres[f] = v));
      ecrire('tvi3.filt', filtres);
      afficherCalques();
      return;
    }
    const b = e.target.closest('[data-f]');
    if (b) {
      filtres[b.dataset.f] = filtres[b.dataset.f] ? 0 : 1;
      ecrire('tvi3.filt', filtres);
      afficherCalques();
      return;
    }
    const g = e.target.closest('[data-bg]');
    if (g) {
      changerFondCarte(g.dataset.bg);
      ecrire('tvi3.bg', fondCarte);
      dessinerFond();
    }
  });
}
