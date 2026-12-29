// @ts-check
/* ================= Données périmées : on garde, on date, on prévient ================= */
import { EN_LIGNE_HTTPS, html } from '../base/outils.js';
import { aujourdhui, FUSEAU, jourDe, minutesMaintenant, secondesDe } from '../base/temps.js';
import { METEO, telechargerMeteo, valeurMeteo } from '../meteo/meteo.js';
// Toute donnée téléchargée (météo aujourd'hui, état des pistes peut-être un jour) reste affichée
// même sans réseau ; on indique simplement de quand elle date et, au-delà d'un seuil, qu'elle est peut-être dépassée.
/** @type {(t: number) => string} */
function texteAge(t) {
  const m = Math.round((Date.now() - t) / 60000);
  if (m < 1) return "à l'instant";
  if (m < 60) return `il y a ${m} min`;
  if (m < 1440) return `il y a ${Math.round(m / 60)} h`;
  return `il y a ${Math.round(m / 1440)} j`;
}
// « de 16 h 35 » le jour même, « du vendredi 11 à 17 h 05 » sinon
/** @type {(t: number) => string} */
function texteQuand(t) {
  const s = secondesDe(t),
    hm = String(Math.floor(s / 3600)).padStart(2, '0') + ' h ' + String(Math.floor(s / 60) % 60).padStart(2, '0');
  return jourDe(t) === aujourdhui()
    ? 'de ' + hm
    : 'du ' +
        new Date(t).toLocaleDateString('fr-FR', { timeZone: FUSEAU, weekday: 'long', day: 'numeric' }) +
        ' à ' +
        hm;
}
// « Prévision de 16 h 35 (il y a 18 min) », en texte simple ; au-delà de okMin minutes, signalée comme dépassée
/** okMin : âge normal au plus, en minutes ; src : début de la phrase. @type {(t: number, okMin: number, src: string) => string} */
export function texteFraicheur(t, okMin, src) {
  const old = (Date.now() - t) / 60000 > okMin;
  return `${old ? '⚠ ' : ''}${src} ${texteQuand(t)} (${texteAge(t)})${old ? (navigator.onLine ? ' : peut-être dépassée, touchez Actualiser' : ' : peut-être dépassée, pas de réseau pour la mettre à jour') : ''}`;
}
/** @type {(t: number, okMin: number, src: string) => string} */
export function ligneFraicheur(t, okMin, src) {
  const old = (Date.now() - t) / 60000 > okMin;
  return html`<p class="small fresh${old ? ' old' : ''}">${texteFraicheur(t, okMin, src)}</p>`;
}
// La météo couvre-t-elle encore aujourd'hui ? (prévision sur 3 jours)
export const meteoCouvre = () =>
  !!METEO && valeurMeteo(1, 'temperature_2m', Math.min(Math.max(minutesMaintenant(), 0), 1439)) !== null;
export function meteoTropVieille() {
  return html`<div class="warn">
    La dernière météo date ${texteQuand(METEO.t)} et ne couvre plus aujourd'hui.
    ${navigator.onLine ? 'Touchez Actualiser.' : 'Elle se mettra à jour dès que vous aurez du réseau.'}
  </div>`;
}
document.addEventListener('visibilitychange', () => {
  if (
    document.visibilityState === 'visible' &&
    EN_LIGNE_HTTPS &&
    navigator.onLine &&
    (!METEO || Date.now() - METEO.t > 3600e3)
  )
    telechargerMeteo();
});
