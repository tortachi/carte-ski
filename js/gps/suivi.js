/*
 * GPS : position sur la carte, enregistrement de la trace du jour (par lots), écran allumé.
 */
import { PRJ } from '../base/constantes.js';
import { ecouter, signaler } from '../base/evenements.js';
import { $, arr, GEO, html, raw, toast } from '../base/outils.js';
import { load, onGrosErreur, save } from '../base/stockage.js';
import { secOf, SIM, todayStr } from '../base/temps.js';
import { focusOn, k, scaleIcons } from '../carte/deplacement.js';
import { HM, zAt } from '../carte/relief.js';
import { ME, setME, ST, T3, VH, VW, X0, Y0 } from '../etat.js';
/*
 * Position GPS, enregistrement des journées, partage d'un point, guidage pas à pas,
 * alerte « il est temps de rentrer » et écran SOS.
 */
/* ================= GPS ================= */
// où autoriser la position sur iPhone (même chemin pour Safari et la carte installée sur l'écran d'accueil)
export const GEO_HELP =
  "Réglages › Confidentialité et sécurité › Service de localisation › Sites web Safari : « Lorsque l'app est active »";
export let watchId = null,
  REC = false,
  wakeL = null,
  lastPt = null,
  firstFix = true,
  GPS_DENIED = false,
  gpsErrT = 0;
export function drawMe() {
  const g = $('#gMe');
  if (!ME) {
    g.innerHTML = '';
    return;
  }
  g.innerHTML = html`<circle class="me0" cx="${ME.x}" cy="${ME.y}" r="${Math.max(1, ME.acc / 10)}" /><g
      transform="translate(${ME.x} ${ME.y})"
      class="ptr"
      ><g class="ic"><circle class="me1" r="8" /></g
    ></g>`;
  scaleIcons();
  if (T3 && T3.me) T3.me(ME.x, ME.y);
}
export function gpsStart() {
  if (watchId !== null) return;
  $('#bGps').style.color = '#1a73e8';
  firstFix = true;
  watchId = navigator.geolocation.watchPosition(
    onPos,
    e => {
      if (e.code === 1) {
        GPS_DENIED = true;
        toast('Localisation refusée : autorisez-la dans ' + GEO_HELP);
        // enregistrement en cours : on garde ce qui a été enregistré et on rend l'écran à sa veille normale
        REC = false;
        save(REC_KEY, '');
        trkFlush();
        wakeOff();
        $('#trkB').textContent = 'Démarrer';
        $('#trkB').classList.add('acc');
        gpsStop();
        return;
      }
      if (Date.now() - gpsErrT > 120000) {
        gpsErrT = Date.now();
        toast('Position indisponible pour le moment');
      }
    },
    { enableHighAccuracy: !ST.eco, maximumAge: ST.eco ? 30000 : 3000, timeout: 30000 }
  );
}
export function gpsStop() {
  if (REC) return;
  signaler('gps-arret');
  if (watchId !== null) navigator.geolocation.clearWatch(watchId);
  watchId = null;
  $('#bGps').style.color = '';
  setME(null);
  drawMe();
}
function onPos(pos) {
  GPS_DENIED = false;
  const c = pos.coords;
  if (!isFinite(c.latitude) || !isFinite(c.longitude)) return;
  const [x, y] = PRJ(c.longitude, c.latitude);
  setME({ x, y, acc: c.accuracy, t: pos.timestamp });
  drawMe();
  if (firstFix) {
    firstFix = false;
    if (x < X0 || x > X0 + VW || y < Y0 || y > Y0 + VH) toast('Vous êtes en dehors du domaine skiable');
    else if ($('#vMap').classList.contains('on')) focusOn(x, y, Math.max(k, 5));
  }
  if (REC) recPoint(pos);
  // guidage pas à pas, alerte de retour (gps/guidage.js, gps/alerte-retour.js)
  signaler('position');
}
export function openMe() {
  if (!ME) return;
  $('#sheetBody').innerHTML = html`<h3><span class="bg-gps badge">GPS</span>Ma position</h3>
    <div class="meta">
      Précision ± ${Math.round(ME.acc)} m${HM ? ' · altitude ≈ ' + Math.round(zAt(ME.x, ME.y)) + ' m' : ''}
    </div>
    <div class="row">
      <button class="btn ghost" data-tact="rdv" data-id="me">Envoyer ma position à l'autre</button
      ><button class="btn ghost" data-act="mesave">Enregistrer ce point</button
      >${REC ? '' : raw('<button class="btn ghost" data-act="gpsoff">Arrêter le GPS</button>')}
    </div>`;
  $('#sheet').classList.add('on');
}
$('#bGps').onclick = () => {
  if (watchId === null) gpsStart();
  else if (ME) focusOn(ME.x, ME.y, Math.max(k, 5));
  else toast('Recherche de la position…');
};
const trkKey = d => 'tvi3.trk.' + d;
/* Trace du jour en cours d'enregistrement : gardée en mémoire et écrite dans le stockage par lots
 * (au plus toutes les 30 s, et dès que l'appli passe en arrière-plan ou s'arrête). Réécrire toute la
 * trace à chaque position, comme avant, coûtait de plus en plus cher au fil de la journée (batterie). */
let trkMem = null, // { d: jour, a: points }
  trkDirty = false,
  trkT = 0;
const TRK_EVERY = 15000; // au pire 15 s de points perdus si iOS ferme l'appli brutalement
// « enregistrement en cours aujourd'hui » : gardé pour reprendre si Safari recharge l'appli (arrière-plan,
// manque de mémoire, mise à jour). Contient le jour, pour ne jamais reprendre l'enregistrement de la veille.
export const REC_KEY = 'tvi3.rec';
const memPleine = () => {
  if (!trkFlush.warned) {
    trkFlush.warned = 1;
    toast('Mémoire du téléphone pleine : supprimez une ancienne journée GPS dans Séjour');
  }
};
// écriture dans IndexedDB refusée plus tard (elle se fait en différé) : même avertissement
onGrosErreur(memPleine);
export function trkFlush() {
  if (!trkMem || !trkDirty) return true;
  if (!save(trkKey(trkMem.d), trkMem.a)) {
    memPleine();
    return false;
  }
  trkDirty = false;
  trkT = Date.now();
  return true;
}
// oublie la trace en mémoire (après suppression, import ou « Tout effacer ») : relue depuis le stockage
export function trkForget(d) {
  if (trkMem && (!d || trkMem.d === d)) {
    trkMem = null;
    trkDirty = false;
  }
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) trkFlush();
});
window.addEventListener('pagehide', trkFlush);
export const trkLoad = d =>
  trkMem && trkMem.d === d
    ? trkMem.a.slice()
    : arr(load(trkKey(d), [])).filter(
        p => Array.isArray(p) && p.length >= 3 && p.every(v => typeof v === 'number' && isFinite(v))
      );
export function recPoint(pos) {
  const c = pos.coords;
  if (c.accuracy > 40) return;
  const [x, y] = PRJ(c.longitude, c.latitude);
  const sec = secOf(pos.timestamp);
  if (
    lastPt &&
    ((ST.eco && sec - lastPt[0] < 30) || (Math.hypot(x - lastPt[1], y - lastPt[2]) * 10 < 6 && sec - lastPt[0] < 20))
  )
    return;
  const p = [sec, +x.toFixed(1), +y.toFixed(1), Math.round(c.accuracy)];
  lastPt = p;
  const d = todayStr();
  if (!trkMem || trkMem.d !== d) {
    trkFlush(); // changement de jour : on termine d'écrire la trace de la veille
    trkMem = { d, a: trkLoad(d) };
    trkT = 0; // premier point de la journée écrit tout de suite
  }
  trkMem.a.push(p);
  trkDirty = true;
  if (Date.now() - trkT >= TRK_EVERY) trkFlush();
  if (trkMem.a.length % 5 === 0) signaler('trace-en-cours');
}
export async function recStart(resumed) {
  gpsStart();
  REC = true;
  lastPt = null;
  save(REC_KEY, todayStr());
  $('#trkB').textContent = 'Arrêter';
  $('#trkB').classList.remove('acc');
  await wakeOn();
  toast(
    resumed
      ? "Enregistrement GPS repris après la réouverture de l'appli"
      : ST.eco
        ? "Enregistrement démarré en économie de batterie : gardez l'écran allumé"
        : "Enregistrement démarré : gardez l'écran allumé"
  );
  signaler('trace-en-cours');
}
// au démarrage : reprend l'enregistrement du jour s'il n'avait pas été arrêté
export function recResume() {
  const d = load(REC_KEY, '');
  if (!d) return;
  if (GEO && !GPS_DENIED && !SIM && d === todayStr()) recStart(true);
  else save(REC_KEY, '');
}
/* Écran toujours allumé pendant l'enregistrement. iOS relâche ce verrou dès que l'appli passe en arrière-plan :
 * on le reprend au retour. Un seul verrou à la fois : en redemander un sans rendre le précédent le laissait
 * actif après « Arrêter » (l'écran ne se mettait plus en veille, batterie vidée). */
export async function wakeOn() {
  if (!('wakeLock' in navigator) || (wakeL && !wakeL.released)) return;
  try {
    wakeL = await navigator.wakeLock.request('screen');
    if (!REC) wakeOff(); // arrêté pendant la demande
  } catch (e) {}
}
export function wakeOff() {
  try {
    wakeL && wakeL.release();
  } catch (e) {}
  wakeL = null;
}
// un seul écouteur pour toute la vie de l'appli (avant, chaque « Démarrer » en ajoutait un de plus)
document.addEventListener('visibilitychange', () => {
  if (REC && document.visibilityState === 'visible') wakeOn();
});
// modifiées depuis d'autres fichiers (un import ne peut pas être réaffecté)
export const setREC = v => (REC = v);
export const setWatchId = v => (watchId = v);
export const setGPS_DENIED = v => (GPS_DENIED = v);
// toucher le point bleu de la carte ouvre la fiche « Ma position »
ecouter('fiche', id => id === 'me' && openMe());
