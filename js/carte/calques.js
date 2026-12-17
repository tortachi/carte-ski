/*
 * Fenêtre « Calques » : ce qui est affiché sur la carte.
 */
import { $, html, svg } from '../base/outils.js';
import { save } from '../base/stockage.js';
import { bgMode, filt, setBgMode, T3 } from '../etat.js';
import { declutter } from './dessin.js';
import { drawBg } from './fonds.js';
import { fermerFiche } from './panneau.js';
/* ================= Calques ================= */
const FP = [
  ['v', 'Vertes', 'var(--v)'],
  ['b', 'Bleues', 'var(--b)'],
  ['r', 'Rouges', 'var(--r)'],
  ['n', 'Noires', '#111'],
  ['f', 'Hors-piste & naturides', '#555']
];
const FO = [
  ['l', 'Remontées', 'var(--lift)'],
  ['resto', 'Restos piste', '#8a3ffc'],
  ['rvil', 'Restos village', '#b48cff'],
  ['pique', 'Pique-nique', '#2e7d32'],
  ['vue', 'Points de vue', '#0e8a7e'],
  ['serv', 'WC, secours, infos', '#0e4a5c'],
  ['mine', 'Mes points', '#c2185b']
];
export function renderLayers() {
  const ch = a =>
    html`${a.map(([f, n]) => html`<button class="chip" data-f="${f}" aria-pressed="${!!filt[f]}"><i class="k-${f}"></i>${n}</button>`)}`;
  $('#chP').innerHTML = ch(FP);
  $('#chO').innerHTML = ch(FO);
  [...FP, ...FO].forEach(([f]) => svg.classList.toggle('hide-' + f, !filt[f]));
  const lbl = a => (a.some(([f]) => !filt[f]) ? 'tout afficher' : 'tout masquer');
  document.querySelectorAll('#lay [data-grp]').forEach(b => (b.textContent = lbl(b.dataset.grp === 'P' ? FP : FO)));
  if (typeof T3 !== 'undefined' && T3) T3.paint();
  const off = [...FP, ...FO].filter(([f]) => !filt[f]).length;
  $('#layBtn').textContent = off ? `Calques · ${off} masqué${off > 1 ? 's' : ''}` : 'Calques';
  declutter();
}
$('#layBtn').onclick = () => {
  $('#lay').classList.toggle('on');
  fermerFiche();
};
$('#lay').addEventListener('click', e => {
  const a = e.target.closest('[data-grp]');
  if (a) {
    const L = a.dataset.grp === 'P' ? FP : FO;
    const v = L.some(([f]) => !filt[f]) ? 1 : 0;
    L.forEach(([f]) => (filt[f] = v));
    save('tvi3.filt', filt);
    renderLayers();
    return;
  }
  const b = e.target.closest('[data-f]');
  if (b) {
    filt[b.dataset.f] = filt[b.dataset.f] ? 0 : 1;
    save('tvi3.filt', filt);
    renderLayers();
    return;
  }
  const g = e.target.closest('[data-bg]');
  if (g) {
    setBgMode(g.dataset.bg);
    save('tvi3.bg', bgMode);
    drawBg();
  }
});
