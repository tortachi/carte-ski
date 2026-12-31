// @ts-check
/*
 * Mode éco et mode gants.
 */
import { ecouter } from '../base/evenements.js';
import { $, avertir } from '../base/outils.js';
import { ecrire } from '../base/stockage.js';
import { detailsCharges } from '../carte/fonds.js';
import { changerFAITES_LE, lireFaitesLe, REGLAGES } from '../etat.js';
import { changerSuiviGps, demarrerGps, suiviGps } from '../gps/suivi.js';
/* ================= Mode éco ================= */
function appliquerEconomie() {
  const on = !!REGLAGES.eco;
  if (on) document.documentElement.dataset.theme = 'dark';
  else if (document.documentElement.dataset.theme === 'dark' && ECONOMIE_REGLEE)
    delete document.documentElement.dataset.theme;
  ECONOMIE_REGLEE = on;
  $('#b3d').hidden = on;
  $('#sEco').checked = on;
  if (on) {
    $('#gHi2') && ($('#gHi2').innerHTML = '');
    detailsCharges.clear();
  }
  if (suiviGps !== null) {
    navigator.geolocation.clearWatch(suiviGps);
    changerSuiviGps(null);
    demarrerGps();
  }
}
let ECONOMIE_REGLEE = false;
export function preparerAffaires() {
  changerFAITES_LE(lireFaitesLe());
  appliquerEconomie();
}

/* ================= Mode gants ================= */
export function appliquerGants() {
  document.body.classList.toggle('gloves', !!REGLAGES.glove);
  $('#sGlove').checked = !!REGLAGES.glove;
}
// Réglages des gants et de l'économie (posés une fois par initialiserAffaires(), appelée par js/main.js)
export function initialiserAffaires() {
  ecouter('eco', appliquerEconomie); // proposée quand la batterie est faible (gps/batterie.js)
  $('#sGlove').onchange = (/** @type {any} */ e) => {
    REGLAGES.glove = e.target.checked;
    ecrire('tvi3.set', REGLAGES);
    appliquerGants();
  };
  $('#sEco').onchange = (/** @type {any} */ e) => {
    REGLAGES.eco = e.target.checked;
    ecrire('tvi3.set', REGLAGES);
    appliquerEconomie();
    avertir(REGLAGES.eco ? 'Mode économie activé' : 'Mode économie désactivé');
  };
}
