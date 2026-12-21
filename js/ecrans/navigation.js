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
    if (/** @type {any} */ (b).dataset.v === pv) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  });
  if (!wide || v === 'vMap') fermerFiche();
  $('#lay').classList.remove('on');
  const titre = v === 'vMap' ? '' : ($('#' + v)?.getAttribute('aria-label') || '') + ' · ';
  document.title = titre + "Carte Tignes – Val d'Isère";
  // chaque écran se redessine lui-même en écoutant 'ecran' (voir quandEcran) ; la carte aussi
  signaler('ecran', pv, v);
  if (pv !== 'vMap' && v !== 'vMap') {
    const el = $('#' + pv);
    if (el) el.scrollTop = 0;
  }
}
// écran ouvert par un bouton qui disparaît avec la carte : le focus va sur son titre, puis revient au bouton
export const ouvrirDepuisCarte = (v, cible) => {
  afficherEcran(v);
  $(cible || `#${v} h2`).focus({ preventScroll: true });
};
export const retourCarte = bouton => {
  afficherEcran('vMap');
  $(bouton).focus({ preventScroll: true });
};
// Boutons et onglets de la barre et des écrans : posés une fois, par initialiserNavigation() (appelée par js/main.js)
export function initialiserNavigation() {
  document.querySelector('#tabs').addEventListener('click', e => {
    const b = /** @type {any} */ (e.target).closest('[data-v]');
    if (b) afficherEcran(b.dataset.v);
  });
  $('#sosBtn').onclick = () => ouvrirDepuisCarte('vSos');
  // « Itinéraire » de la carte : l'écran Aujourd'hui, la section Itinéraire ouverte, à l'endroit où elle se trouve
  $('#itinBtn').onclick = () => {
    afficherEcran('vToday');
    $('#tdItin').open = true;
    faireDefilerVers($('#tdItin'), true);
  };
  $('#skip').onclick = e => {
    e.preventDefault(); // pas de « #contenu » dans l'adresse : le bouton retour est géré par js/donnees/retour.js
    $('#contenu').focus();
  };
  document.querySelector('.secnav').addEventListener('click', e => {
    const a = /** @type {any} */ (e.target).closest('a');
    if (!a) return;
    e.preventDefault();
    const t = document.querySelector(a.getAttribute('href'));
    if (!t) return;
    // chaque section de Séjour est un menu déroulant : le toucher l'ouvre, comme le planning
    const d = t.querySelector(':scope > details');
    if (d) d.open = true;
    faireDefilerVers(t, true);
  });
  $('#sosBack').onclick = () => retourCarte('#sosBtn');
}
