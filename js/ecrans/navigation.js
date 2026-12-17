/*
 * Onglets et navigation entre les écrans (afficherEcran). Les écrans s'abonnent avec quandEcran(id, f).
 */
import { ecouter, signaler } from '../base/evenements.js';
import { $, faireDefilerVers } from '../base/outils.js';
import { fermerFiche } from '../carte/panneau.js';
import { changerPANNEAU, GRAND_ECRAN, PANNEAU, PANNEAUX, PISTES } from '../etat.js';
/* ================= Onglets ================= */
// f() sera appelée chaque fois que l'écran id apparaît (une fois les données du domaine chargées)
export function quandEcran(id, f) {
  ecouter('ecran', pv => {
    if (pv === id && PISTES.length) f();
  });
}
export function afficherEcran(v) {
  const wide = GRAND_ECRAN.matches;
  if (PANNEAUX.includes(v)) changerPANNEAU(v);
  const pv = wide && v === 'vMap' ? PANNEAU : v;
  document.querySelectorAll('.view').forEach(s => s.classList.toggle('on', s.id === pv || (wide && s.id === 'vMap')));
  document.querySelectorAll('#tabs button').forEach(b => {
    if (b.dataset.v === pv) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  });
  if (!wide || v === 'vMap') fermerFiche();
  $('#lay').classList.remove('on');
  // chaque écran se redessine lui-même en écoutant 'ecran' (voir quandEcran) ; la carte aussi
  signaler('ecran', pv, v);
  if (pv !== 'vMap' && v !== 'vMap') {
    const el = $('#' + pv);
    if (el) el.scrollTop = 0;
  }
}
document.querySelector('#tabs').addEventListener('click', e => {
  const b = e.target.closest('[data-v]');
  if (b) afficherEcran(b.dataset.v);
});
$('#sosBtn').onclick = () => afficherEcran('vSos');
document.querySelector('.secnav').addEventListener('click', e => {
  const a = e.target.closest('a');
  if (!a) return;
  e.preventDefault();
  const t = document.querySelector(a.getAttribute('href'));
  if (t) faireDefilerVers(t, true);
});
$('#sosBack').onclick = () => afficherEcran('vMap');
$('#srchBtn').onclick = () => {
  afficherEcran('vList');
  $('.nearbox').hidden = !!$('#q').value.trim();
};
$('#srchBack').onclick = () => afficherEcran('vMap');
