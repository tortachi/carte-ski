/*
 * Alerte de retour : prévient quand il est temps de rentrer (son, vibration, bandeau).
 */
import { ecouter, signaler } from '../base/evenements.js';
import { $, dureeTexte, GPS_DISPONIBLE, heureTexte } from '../base/outils.js';
import { aujourdhui, minutesMaintenant } from '../base/temps.js';
import { afficherEcran } from '../ecrans/navigation.js';
import { CARTE_HAUTEUR, CARTE_LARGEUR, CARTE_X, CARTE_Y, MA_POSITION, REGLAGES } from '../etat.js';
import { noeudsProches } from '../logique/reseau.js';
import { dernierDepart, noeudsDuLieu, reseauOuNul } from '../trajet/calcul.js';
import { changerDepart, lieuxEnPlus, remplirLieux } from '../trajet/lieux.js';
/* ================= Alerte retour automatique ================= */
let derniereVerifRetour = 0,
  alertesDonnees = {};
export async function verifierRetour(force) {
  if (!GPS_DISPONIBLE || !MA_POSITION) return;
  const now = minutesMaintenant();
  if (!force && Date.now() - derniereVerifRetour < 55000) return;
  derniereVerifRetour = Date.now();
  const p = $('#retPill');
  if (
    now < 11 * 60 ||
    now > 19 * 60 ||
    MA_POSITION.x < CARTE_X ||
    MA_POSITION.x > CARTE_X + CARTE_LARGEUR ||
    MA_POSITION.y < CARTE_Y ||
    MA_POSITION.y > CARTE_Y + CARTE_HAUTEUR
  ) {
    p.hidden = true;
    return;
  }
  const G = await reseauOuNul();
  if (!G || !MA_POSITION) return;
  const src = noeudsProches(G, MA_POSITION.x, MA_POSITION.y),
    dst = noeudsDuLieu(G, 'home:');
  if (dst.some(d => Math.hypot(G.X[2 * d] - MA_POSITION.x, G.X[2 * d + 1] - MA_POSITION.y) < 30)) {
    p.hidden = true;
    return;
  }
  const D = dernierDepart(G, src, dst, REGLAGES.lvl);
  if (!D) {
    p.hidden = true;
    return;
  }
  let txt,
    cls = '',
    left;
  // vent fort prévu : l'heure la plus prudente (si les liaisons ferment avec le vent), avec 💨 devant
  const venteux = D.skiVent !== null && D.skiVent !== undefined && D.skiVent >= now;
  if (venteux) {
    left = D.skiVent - now;
    txt = `💨 Retour : partir avant ${heureTexte(D.skiVent)} si le vent ferme les liaisons`;
    cls = left <= 15 ? 'late' : 'warn';
  } else if (D.free) {
    txt = `Retour : ${dureeTexte(D.skiT)} à skis, sans remontée`;
    left = 999;
  } else if (D.ski !== null && D.ski >= now) {
    left = D.ski - now;
    txt =
      left <= 1
        ? `Retour : partez maintenant (avant ${heureTexte(D.ski)})`
        : `Retour : partir avant ${heureTexte(D.ski)} · ${dureeTexte(left * 60)}`;
    cls = left <= 15 ? 'late' : left <= 30 ? 'warn' : '';
  } else if (D.bus !== null && D.bus >= now) {
    left = D.bus - now;
    txt = `Liaison ratée : train violet, partir avant ${heureTexte(D.bus)}`;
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
  const day = aujourdhui(),
    due = [30, 15].filter(th => left >= 0 && left <= th && !alertesDonnees[day + th]);
  if (due.length) {
    due.forEach(th => (alertesDonnees[day + th] = 1));
    alerteRetour(left, txt);
  }
}
/* Alerte qui reste à l'écran jusqu'à « J'ai vu » (un message de 3 s passe inaperçu sur les pistes),
 * avec un bip et une vibration quand le téléphone le permet. Limite d'une page web : l'appli doit être
 * ouverte, GPS allumé. iPhone : pas de vibration, et le bip se tait si le téléphone est en silencieux. */
export function alerteRetour(left, txt) {
  $('#retAT').textContent = `Plus que ${left} min pour repartir vers la maison`;
  $('#retAS').textContent = txt;
  $('#retAlert').hidden = false;
  try {
    navigator.vibrate && navigator.vibrate([300, 150, 300]);
  } catch (e) {}
  bip();
}
$('#retAOk').onclick = () => ($('#retAlert').hidden = true);
$('#retAGo').onclick = () => {
  $('#retAlert').hidden = true;
  $('#retPill').onclick();
};
// le son n'est permis qu'après un geste de l'utilisateur : on prépare l'audio au premier appui
let AUDIO = null;
document.addEventListener(
  'pointerdown',
  () => {
    try {
      if (!AUDIO && (window.AudioContext || window.webkitAudioContext))
        AUDIO = new (window.AudioContext || window.webkitAudioContext)();
      if (AUDIO && AUDIO.state === 'suspended') AUDIO.resume();
    } catch (e) {}
  },
  { capture: true }
);
function bip() {
  try {
    if (!AUDIO) return;
    const t = AUDIO.currentTime;
    [0, 0.35, 0.7].forEach(d => {
      const o = AUDIO.createOscillator(),
        g = AUDIO.createGain();
      o.frequency.value = 880;
      g.gain.setValueAtTime(0.0001, t + d);
      g.gain.exponentialRampToValueAtTime(0.4, t + d + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.25);
      o.connect(g).connect(AUDIO.destination);
      o.start(t + d);
      o.stop(t + d + 0.3);
    });
  } catch (e) {}
}
$('#retPill').onclick = () => {
  lieuxEnPlus.from = null;
  remplirLieux();
  $('#rFrom').value = 'gps:';
  $('#rTo').value = 'home:';
  changerDepart(minutesMaintenant());
  afficherEcran('vToday');
  signaler('calculer-trajet');
};
setInterval(() => verifierRetour(), 60000);
ecouter('position', verifierRetour);
