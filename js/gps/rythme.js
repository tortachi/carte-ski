// @ts-check
/*
 * Réglage « rythme » mesuré d'après les traces GPS de ce téléphone (calcul : js/logique/rythme.js). Rien n'est envoyé.
 */
import { ecouter, signaler } from '../base/evenements.js';
import { $, distanceTexte, html } from '../base/outils.js';
import { ecrire } from '../base/stockage.js';
import { altitudeEn, altitudes } from '../carte/relief.js';
import { PISTES, REGLAGES } from '../etat.js';
import { casesDesPistes, DESCENTE_MIN, mesurerDescentes, rythmeMesure } from '../logique/rythme.js';
import { lireTrace } from './trace-stockage.js';
import { joursAvecTrace } from './traces.js';
// les derniers jours seulement : on progresse, et la neige change
const JOURS = 5;
/** « calme », « rapide », « mesuré ×1,15 »… @type {() => string} */
export function nomRythme() {
  if (REGLAGES.paceMesure) return 'mesuré ×' + String(REGLAGES.pace).replace('.', ',');
  return REGLAGES.pace < 1 ? 'calme' : REGLAGES.pace > 1 ? 'rapide' : 'moyen';
}
export function afficherRythme() {
  $('#sRythmeT').textContent = REGLAGES.paceMesure
    ? `Rythme ${nomRythme()} (1 : moyen), d’après vos traces. Choisissez Calme, Moyen ou Rapide pour revenir.`
    : 'Vos traces GPS peuvent régler le rythme. Tout reste dans ce téléphone.';
}
/** Mesure et applique le rythme ; renvoie les mètres de descente trouvés. @type {() => Promise<{ metres: number, rythme: number | null }>} */
async function mesurer() {
  await altitudes();
  const cases = casesDesPistes(/** @type {any} */ (PISTES)),
    total = { metres: 0, reel: 0, prevu: 0 };
  for (const jour of joursAvecTrace().slice(0, JOURS)) {
    const b = mesurerDescentes(lireTrace(jour), /** @type {any} */ (PISTES), cases, altitudeEn);
    total.metres += b.metres;
    total.reel += b.reel;
    total.prevu += b.prevu;
  }
  const rythme = rythmeMesure(total);
  if (rythme !== null) {
    REGLAGES.pace = rythme;
    REGLAGES.paceMesure = true;
    ecrire('tvi3.set', REGLAGES);
    signaler('sejour');
    signaler('heure-limite');
    signaler('trajet-change');
  }
  return { metres: total.metres, rythme };
}
// Fin d'un enregistrement : le rythme déjà mesuré suit la nouvelle journée
ecouter('trace-finie', () => {
  if (REGLAGES.paceMesure) mesurer().catch(() => {}); // relief absent : l'ancienne mesure reste
});
async function mesurerAuToucher() {
  const zone = $('#sRythmeT');
  $('#sRythme').disabled = true;
  try {
    const { metres, rythme } = await mesurer();
    zone.textContent =
      rythme === null
        ? metres
          ? `Pas encore assez de ski enregistré : ${distanceTexte(metres)} de descente sur les ${distanceTexte(DESCENTE_MIN)} nécessaires.`
          : 'Aucune descente enregistrée : sur la carte, touchez « Trace » avant de skier.'
        : `Rythme ${nomRythme()} (1 : moyen), mesuré sur ${distanceTexte(metres)} de descente.`;
  } catch (e) {
    zone.innerHTML = html`Mesure impossible : le relief n’est pas chargé. Réessayez avec du réseau.`;
  } finally {
    $('#sRythme').disabled = false;
  }
}
// Bouton de mesure, posé une fois par initialiserRythme() (appelée par js/main.js)
export function initialiserRythme() {
  $('#sRythme').onclick = mesurerAuToucher;
}
