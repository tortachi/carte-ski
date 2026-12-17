/*
 * Démarrage : lecture de data.json et du stockage, puis init() remplit l'état et dessine chaque écran.
 * Lancé en dernier (js/main.js) : tous les modules sont chargés.
 */
import { swRegister } from './appli/mise-a-jour.js';
import { initToday } from './aujourdhui/ecran.js';
import { rdvRead } from './aujourdhui/rendez-vous.js';
import { $, arr, GEO, HOSTED, html, isHM, obj, pick, svg } from './base/outils.js';
import { load, ouvrirStockage } from './base/stockage.js';
import { renderLayers } from './carte/calques.js';
import { focusOn } from './carte/deplacement.js';
import { draw } from './carte/dessin.js';
import { drawBg } from './carte/fonds.js';
import { heights } from './carte/relief.js';
import { initExtras2 } from './ecrans/affaires.js';
import { renderList } from './ecrans/chercher.js';
import { renderIt } from './ecrans/idees.js';
import { renderMe } from './ecrans/reglages.js';
import { byId, DAY, remplirEtat, setDAY } from './etat.js';
import { readShared } from './gps/partage.js';
import { recResume } from './gps/suivi.js';
import { chargerMeteo, fetchWx, renderWx, WX } from './meteo/meteo.js';
import { initRoute } from './trajet/lieux.js';
export function bootFail(code) {
  const l = $('#loading');
  if (!l) return;
  l.innerHTML = html`<div class="tc pad20">
    <p>${code ? 'Un problème est survenu au démarrage.' : "La carte n'a pas pu se charger (réseau ?)."}</p>
    <button class="btn" id="bootRetry">Réessayer</button>
  </div>`;
  // pas de onclick="…" dans le HTML : la politique de sécurité (CSP, voir index.html) l'interdit
  $('#bootRetry').onclick = () => location.reload();
}
// Démarrage de l'appli, une fois data.json lu : état rempli, puis chaque écran dessiné
export function init(D) {
  remplirEtat(D);
  $('#loading').remove();
  draw();
  drawBg();
  renderLayers();
  renderIt();
  renderList();
  renderMe();
  initRoute();
  initExtras();
  initExtras2();
  focusOn(720, 790, svg.clientWidth < 700 ? 2.3 : 1.3);
  initToday();
}
/* ================= Démarrage des extras ================= */
export function initExtras() {
  setDAY(
    Object.assign(
      { list: [], lunch: '', lt: '12:30', ld: 60, from: 'home:', dep: '09:00', snow: true },
      obj(load('tvi3.day', {}))
    )
  );
  DAY.list = arr(DAY.list)
    .filter(id => byId[id])
    .slice(0, 14);
  if (typeof DAY.from !== 'string') DAY.from = 'home:';
  if (typeof DAY.lunch !== 'string') DAY.lunch = '';
  if (!isHM(DAY.dep)) DAY.dep = '09:00';
  if (!isHM(DAY.lt)) DAY.lt = '12:30';
  DAY.ld = pick(+DAY.ld, [45, 60, 90], 60);
  DAY.snow = DAY.snow !== false;
  if (GEO) {
    $('#bGps').hidden = false;
    $('#gpsCard').hidden = false;
  }

  recResume();
  heights().catch(() => {});
  renderWx();
  if (HOSTED && navigator.onLine && (!WX || Date.now() - WX.t > 3600e3)) fetchWx();
  window.addEventListener('online', () => {
    if (!WX || Date.now() - WX.t > 3600e3) fetchWx();
  });
  rdvRead();
  readShared();
  swRegister(); // mise à jour de l'appli : js/appli/mise-a-jour.js
}

/* ================= Démarrage ================= */
// Lancé en dernier : tous les modules sont chargés.
// data.json et le stockage (IndexedDB : traces GPS, météo) sont lus en même temps
const lireDonnees = fetch('data.json').then(r => {
  if (!r.ok) throw 0;
  return r.json();
});
Promise.all([lireDonnees, ouvrirStockage()])
  .then(([D]) => {
    chargerMeteo();
    try {
      init(D);
    } catch (e) {
      console.error(e);
      bootFail(true);
    }
  })
  .catch(() => bootFail(false));
