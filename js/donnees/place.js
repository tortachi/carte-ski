// @ts-check
/* ================= Place prise par les données =================
 * Safari garde environ 5 millions de caractères dans le stockage local (petites données : réglages, pistes
 * faites, points…) ; au-delà, plus rien ne s'enregistre : on prévient dès 80 %. Les traces GPS et la météo
 * sont dans IndexedDB (voir js/base/stockage.js), qui n'a pas cette limite : affichées à part. */
import { $ } from '../base/outils.js';
import { placeOccupee } from '../base/stockage.js';
import { quandEcran } from '../ecrans/navigation.js';
const PLACE_MAX = 5e6;
export function afficherPlace() {
  const o = $('#bkMem');
  if (!o) return;
  const { petites, grosses } = placeOccupee(),
    mo = (/** @type {number} */ n) => (n / 1e6).toFixed(1).replace('.', ',') + ' Mo';
  const pc = Math.min(100, Math.round((petites / PLACE_MAX) * 100)),
    full = pc >= 80;
  o.hidden = false;
  o.textContent =
    `Place occupée par vos données : ${mo(petites)} sur environ 5 Mo (${pc} %)` +
    (grosses ? `, plus ${mo(grosses)} de traces GPS et de météo, sans cette limite` : '') +
    (full ? '. Presque plein : exportez, puis effacez des pistes faites ou des points perso.' : '.');
  o.style.color = full ? 'var(--r)' : '';
  o.style.fontWeight = full ? '700' : '';
}
quandEcran('vMe', afficherPlace);
