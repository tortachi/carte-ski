// @ts-check
/*
 * Rappel de pause : après 1 h, 1 h 30 ou 2 h de ski sans arrêt de 10 minutes, pendant l'enregistrement de la trace.
 */
import { ecouter } from '../base/evenements.js';
import { $, avertir, dureeTexte } from '../base/outils.js';
import { ecrire } from '../base/stockage.js';
import { aujourdhui } from '../base/temps.js';
import { quandEcran } from '../ecrans/navigation.js';
import { REGLAGES } from '../etat.js';
import { sansPause } from '../logique/pause.js';
import { ENREGISTREMENT } from './suivi.js';
import { lireTrace } from './trace-stockage.js';
import { annoncer } from './voix.js';
const RAPPEL = 30 * 60000; // pas deux rappels en moins d'une demi-heure
let dernierCalcul = 0,
  dernierRappel = 0;
ecouter('position', () => {
  const pause = REGLAGES.pause || 0,
    now = Date.now();
  if (!pause || !ENREGISTREMENT || now - dernierCalcul < 60000 || now - dernierRappel < RAPPEL) return;
  dernierCalcul = now;
  const s = sansPause(lireTrace(aujourdhui()));
  if (s < pause * 60) return;
  dernierRappel = now;
  const texte = `${dureeTexte(s)} sans vraie pause : buvez, mangez, reposez vos jambes`;
  avertir(texte, true);
  annoncer('pause' + now, texte);
  navigator.vibrate?.([200, 100, 200]);
});
quandEcran('vMe', () => ($('#sPause').value = String(REGLAGES.pause || 0)));
export function initialiserPause() {
  $('#sPause').onchange = (/** @type {any} */ e) => {
    REGLAGES.pause = +e.target.value;
    ecrire('tvi3.set', REGLAGES);
  };
}
