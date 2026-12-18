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
const FILTRES_PISTES = [
  ['v', 'Vertes', 'var(--v)'],
  ['b', 'Bleues', 'var(--b)'],
  ['r', 'Rouges', 'var(--r)'],
  ['n', 'Noires', '#111'],
  ['f', 'Naturides', '#555'],
  ['h', 'Hors-piste', 'var(--h)']
];
const FILTRES_AUTRES = [
  ['l', 'Remontées', 'var(--lift)'],
  ['lfx', 'Remontées fermées', '#888'],
  ['resto', 'Restos piste', '#8a3ffc'],
  ['rvil', 'Restos village', '#b48cff'],
  ['pique', 'Pique-nique', '#2e7d32'],
  ['vue', 'Points de vue', '#0e8a7e'],
  ['serv', 'WC, secours, infos', '#0e4a5c'],
  ['mine', 'Mes points', '#c2185b']
];
export function afficherCalques() {
  const ch = a =>
    html`${a.map(([f, n]) => html`<button class="chip" data-f="${f}" aria-pressed="${!!filtres[f]}"><i class="k-${f}"></i>${n}</button>`)}`;
  $('#chP').innerHTML = ch(FILTRES_PISTES);
  $('#chO').innerHTML = ch(FILTRES_AUTRES);
  [...FILTRES_PISTES, ...FILTRES_AUTRES].forEach(([f]) => carteSvg.classList.toggle('hide-' + f, !filtres[f]));
  const lbl = a => (a.some(([f]) => !filtres[f]) ? 'tout afficher' : 'tout masquer');
  document
    .querySelectorAll('#lay [data-grp]')
    .forEach(b => (b.textContent = lbl(b.dataset.grp === 'P' ? FILTRES_PISTES : FILTRES_AUTRES)));
  if (typeof VUE_3D !== 'undefined' && VUE_3D) VUE_3D.paint();
  const off = [...FILTRES_PISTES, ...FILTRES_AUTRES].filter(([f]) => !filtres[f]).length;
  $('#layBtn').textContent = off ? `Calques · ${off} masqué${off > 1 ? 's' : ''}` : 'Calques';
  desencombrer();
}
const panneauCalques = $('#lay');
const boutonCalques = $('#layBtn');
panneauCalques.setAttribute('aria-hidden', 'true');
panneauCalques.inert = true;
new MutationObserver(() => {
  const ouvert = panneauCalques.classList.contains('on');
  panneauCalques.setAttribute('aria-hidden', String(!ouvert));
  panneauCalques.inert = !ouvert;
  boutonCalques.setAttribute('aria-expanded', String(ouvert));
}).observe(panneauCalques, { attributes: true, attributeFilter: ['class'] });
boutonCalques.setAttribute('aria-controls', 'lay');
boutonCalques.setAttribute('aria-expanded', 'false');
boutonCalques.onclick = () => {
  const ouvrir = !panneauCalques.classList.contains('on');
  panneauCalques.classList.toggle('on', ouvrir);
  panneauCalques.setAttribute('aria-hidden', String(!ouvrir));
  panneauCalques.inert = !ouvrir;
  boutonCalques.setAttribute('aria-expanded', String(ouvrir));
  fermerFiche();
  if (ouvrir) panneauCalques.querySelector('button')?.focus();
};
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && panneauCalques.classList.contains('on')) {
    e.preventDefault();
    panneauCalques.classList.remove('on');
    panneauCalques.setAttribute('aria-hidden', 'true');
    panneauCalques.inert = true;
    boutonCalques.setAttribute('aria-expanded', 'false');
    boutonCalques.focus();
  }
});
$('#lay').addEventListener('click', e => {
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
