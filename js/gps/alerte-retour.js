/*
 * Alerte de retour : prévient quand il est temps de rentrer (son, vibration, bandeau).
 */
import { ecouter, signaler } from '../base/evenements.js';
import { $, dur, fmt, GEO } from '../base/outils.js';
import { nowMin, todayStr } from '../base/temps.js';
import { go } from '../ecrans/navigation.js';
import { ME, ST, VH, VW, X0, Y0 } from '../etat.js';
import { nearK } from '../logique/reseau.js';
import { graphOr, latestDep, placeNodes } from '../trajet/calcul.js';
import { extraOpt, fillPlaces, setDep } from '../trajet/lieux.js';
/* ================= Alerte retour automatique ================= */
let retLast = 0,
  retWarned = {};
export async function retTick(force) {
  if (!GEO || !ME) return;
  const now = nowMin();
  if (!force && Date.now() - retLast < 55000) return;
  retLast = Date.now();
  const p = $('#retPill');
  if (now < 11 * 60 || now > 19 * 60 || ME.x < X0 || ME.x > X0 + VW || ME.y < Y0 || ME.y > Y0 + VH) {
    p.hidden = true;
    return;
  }
  const G = await graphOr();
  if (!G || !ME) return;
  const src = nearK(G, ME.x, ME.y),
    dst = placeNodes(G, 'home:');
  if (dst.some(d => Math.hypot(G.X[2 * d] - ME.x, G.X[2 * d + 1] - ME.y) < 30)) {
    p.hidden = true;
    return;
  }
  const D = latestDep(G, src, dst, ST.lvl);
  if (!D) {
    p.hidden = true;
    return;
  }
  let txt,
    cls = '',
    left;
  if (D.free) {
    txt = `Retour : ${dur(D.skiT)} à skis, sans remontée`;
    left = 999;
  } else if (D.ski !== null && D.ski >= now) {
    left = D.ski - now;
    txt =
      left <= 1
        ? `Retour : partez maintenant (avant ${fmt(D.ski)})`
        : `Retour : partir avant ${fmt(D.ski)} · ${dur(left * 60)}`;
    cls = left <= 15 ? 'late' : left <= 30 ? 'warn' : '';
  } else if (D.bus !== null && D.bus >= now) {
    left = D.bus - now;
    txt = `Liaison ratée : train violet, partir avant ${fmt(D.bus)}`;
    cls = 'late';
  } else {
    txt = 'Retour difficile : appelez une navette ou un taxi';
    cls = 'late';
    left = -1;
  }
  p.textContent = txt;
  p.className = 'retpill ' + cls;
  p.hidden = false;
  // une seule alerte même si l'appli est ouverte tard (à 10 min, les seuils 30 et 15 min sont passés tous les deux)
  const day = todayStr(),
    due = [30, 15].filter(th => left >= 0 && left <= th && !retWarned[day + th]);
  if (due.length) {
    due.forEach(th => (retWarned[day + th] = 1));
    retAlert(left, txt);
  }
}
/* Alerte qui reste à l'écran jusqu'à « J'ai vu » (un message de 3 s passe inaperçu sur les pistes),
 * avec un bip et une vibration quand le téléphone le permet. Limite d'une page web : l'appli doit être
 * ouverte, GPS allumé. iPhone : pas de vibration, et le bip se tait si le téléphone est en silencieux. */
export function retAlert(left, txt) {
  $('#retAT').textContent = `Plus que ${left} min pour repartir vers la maison`;
  $('#retAS').textContent = txt;
  $('#retAlert').hidden = false;
  try {
    navigator.vibrate && navigator.vibrate([300, 150, 300]);
  } catch (e) {}
  beep();
}
$('#retAOk').onclick = () => ($('#retAlert').hidden = true);
$('#retAGo').onclick = () => {
  $('#retAlert').hidden = true;
  $('#retPill').onclick();
};
// le son n'est permis qu'après un geste de l'utilisateur : on prépare l'audio au premier appui
let AUD = null;
document.addEventListener(
  'pointerdown',
  () => {
    try {
      if (!AUD && (window.AudioContext || window.webkitAudioContext))
        AUD = new (window.AudioContext || window.webkitAudioContext)();
      if (AUD && AUD.state === 'suspended') AUD.resume();
    } catch (e) {}
  },
  { capture: true }
);
function beep() {
  try {
    if (!AUD) return;
    const t = AUD.currentTime;
    [0, 0.35, 0.7].forEach(d => {
      const o = AUD.createOscillator(),
        g = AUD.createGain();
      o.frequency.value = 880;
      g.gain.setValueAtTime(0.0001, t + d);
      g.gain.exponentialRampToValueAtTime(0.4, t + d + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.25);
      o.connect(g).connect(AUD.destination);
      o.start(t + d);
      o.stop(t + d + 0.3);
    });
  } catch (e) {}
}
$('#retPill').onclick = () => {
  extraOpt.from = null;
  fillPlaces();
  $('#rFrom').value = 'gps:';
  $('#rTo').value = 'home:';
  setDep(nowMin());
  go('vToday');
  signaler('calculer-trajet');
};
setInterval(() => retTick(), 60000);
ecouter('position', retTick);
