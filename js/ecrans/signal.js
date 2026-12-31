// @ts-check
/*
 * SOS : signal de détresse à l'écran et au haut-parleur (six par minute, puis une minute de pause), numéro de balise
 * et fiche médicale. Moins de trois éclairs par seconde : au-delà, un écran peut déclencher une crise d'épilepsie.
 */
import { $, html } from '../base/outils.js';
import { avecEcranAllume } from '../gps/suivi.js';
import { quandEcran } from './navigation.js';
import { ficheMedicaleHTML } from './pense-bete.js';
import { numeroBaliseChange } from './sos.js';
const TOUR = 120, // secondes : une minute de signaux, une minute de pause
  ECART = 10,
  DUREE = 1.5;
let minuterie = 0,
  debut = 0;
/** @type {AudioContext | null} */
let son = null;
/** @type {OscillatorNode | null} */
let note = null;
/** @type {GainNode | null} */
let volume = null;
function battre() {
  const t = ((performance.now() - debut) / 1000) % TOUR,
    actif = t < 60 && t % ECART < DUREE;
  $('#dlgSignal').classList.toggle('blanc', actif);
  $('#signalT').textContent = t < 60 ? 'SOS' : 'Pause : écoutez la réponse';
  if (volume) volume.gain.value = actif ? 1 : 0;
}
async function lancer() {
  arreter();
  debut = performance.now();
  $('#dlgSignal').classList.add('on');
  minuterie = setInterval(battre, 100);
  battre();
  avecEcranAllume(true);
  try {
    son = new AudioContext();
    note = son.createOscillator();
    volume = son.createGain();
    note.type = 'square';
    note.frequency.value = 3000; // hauteur d'un sifflet
    volume.gain.value = 0;
    note.connect(volume).connect(son.destination);
    note.start();
    await son.resume();
  } catch (e) {} // sans son, l'écran clignote quand même
}
function arreter() {
  clearInterval(minuterie);
  minuterie = 0;
  son?.close().catch(() => {});
  son = note = volume = null;
  avecEcranAllume(false);
  $('#dlgSignal').classList.remove('on', 'blanc');
}
quandEcran('vSos', () => ($('#sosFiche').innerHTML = html`${ficheMedicaleHTML()}`));
export function initialiserSignal() {
  $('#sosSignal').onclick = lancer;
  $('#signalX').onclick = arreter;
  $('#sosBalise').oninput = () => numeroBaliseChange();
  // fermée autrement (Échap, retour d'Android) : le son s'arrête aussi
  new MutationObserver(() => minuterie && !$('#dlgSignal').classList.contains('on') && arreter()).observe(
    $('#dlgSignal'),
    { attributeFilter: ['class'] }
  );
}
