/* ================= Données périmées : on garde, on date, on prévient ================= */
import { HOSTED, html } from '../base/outils.js';
import { dayOf, nowMin, secOf, todayStr, TZ } from '../base/temps.js';
import { fetchWx, WX, wxVal } from '../meteo/meteo.js';
// Toute donnée téléchargée (météo aujourd'hui, état des pistes peut-être un jour) reste affichée
// même sans réseau ; on indique simplement de quand elle date et, au-delà d'un seuil, qu'elle est peut-être dépassée.
function ageTxt(t) {
  const m = Math.round((Date.now() - t) / 60000);
  if (m < 1) return "à l'instant";
  if (m < 60) return `il y a ${m} min`;
  if (m < 1440) return `il y a ${Math.round(m / 60)} h`;
  return `il y a ${Math.round(m / 1440)} j`;
}
// « de 16 h 35 » le jour même, « du vendredi 11 à 17 h 05 » sinon
function whenTxt(t) {
  const s = secOf(t),
    hm = String(Math.floor(s / 3600)).padStart(2, '0') + ' h ' + String(Math.floor(s / 60) % 60).padStart(2, '0');
  return dayOf(t) === todayStr()
    ? 'de ' + hm
    : 'du ' + new Date(t).toLocaleDateString('fr-FR', { timeZone: TZ, weekday: 'long', day: 'numeric' }) + ' à ' + hm;
}
export function freshLine(t, okMin, src) {
  const old = (Date.now() - t) / 60000 > okMin;
  return html`<p class="small fresh${old ? ' old' : ''}">
    ${old ? '⚠ ' : ''}${src} ${whenTxt(t)}
    (${ageTxt(t)})${old ? (navigator.onLine ? ' : peut-être dépassée, touchez Actualiser' : ' : peut-être dépassée, pas de réseau pour la mettre à jour') : ''}
  </p>`;
}
// La météo couvre-t-elle encore aujourd'hui ? (prévision sur 3 jours)
export const wxCovers = () => !!WX && wxVal(1, 'temperature_2m', Math.min(Math.max(nowMin(), 0), 1439)) !== null;
export function wxTooOld() {
  return html`<div class="warn">
    La dernière météo date ${whenTxt(WX.t)} et ne couvre plus aujourd'hui.
    ${navigator.onLine ? 'Touchez Actualiser.' : 'Elle se mettra à jour dès que vous aurez du réseau.'}
  </div>`;
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && HOSTED && navigator.onLine && (!WX || Date.now() - WX.t > 3600e3))
    fetchWx();
});
