/* ================= Plusieurs onglets ouverts =================
 * Chaque onglet réécrit toutes les pistes faites, favoris et points : sans resynchronisation,
 * le dernier onglet qui enregistre effacerait ce que l'autre vient d'ajouter. */
import { signaler } from '../base/evenements.js';
import { arr, obj } from '../base/outils.js';
import { load } from '../base/stockage.js';
import { drawDone, drawPoi } from '../carte/dessin.js';
import { renderList } from '../ecrans/chercher.js';
import { renderIt } from '../ecrans/idees.js';
import { renderMe } from '../ecrans/reglages.js';
import { byId, cleanPois, DAY, loadDoneAt, setDone, setDONEAT, setFav, setMine } from '../etat.js';
import { REC } from '../gps/suivi.js';
import { renderDayList } from '../meteo/journee.js';
import { fillPlaces } from '../trajet/lieux.js';
import { BK_SKIP } from './sauvegarde.js';
let STALE = false;
function syncFromStorage() {
  const ids = v => arr(v).filter(i => typeof i === 'string');
  setDone(new Set(ids(load('tvi3.done', []))));
  setFav(new Set(ids(load('tvi3.fav', []))));
  setMine(cleanPois(load('tvi3.pois', [])));
  setDONEAT(loadDoneAt());
  DAY.list = arr(obj(load('tvi3.day', {})).list)
    .filter(id => byId[id])
    .slice(0, 14);
  drawPoi();
  drawDone();
  renderList();
  renderMe();
  renderIt();
  renderDayList();
  fillPlaces();
  signaler('aujourdhui');
}
window.addEventListener('storage', e => {
  if (!e.key || !e.key.startsWith('tvi3.') || BK_SKIP.has(e.key)) return;
  // onglet en arrière-plan : on recharge tout quand il revient (sauf GPS en cours) ; sinon on resynchronise
  if (document.hidden && !REC) STALE = true;
  else syncFromStorage();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden || !STALE) return;
  STALE = false;
  location.reload();
});
