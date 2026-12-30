// @ts-check
/*
 * Guidage à la voix : la synthèse vocale du téléphone dit chaque étape, sans réseau avec une voix installée.
 * Le téléphone peut rester dans la poche, écran allumé (écran noir compris). Au choix : bouton de la bande de guidage ou
 * Séjour › Réglages. Une phrase n'est dite qu'une fois par trajet : voir annoncer().
 */
import { $, avertir } from '../base/outils.js';
import { ecrire } from '../base/stockage.js';
import { REGLAGES } from '../etat.js';

const synthese = () => ('speechSynthesis' in window ? window.speechSynthesis : null);
/** Phrases déjà dites pour ce trajet. @type {Set<string>} */
const dites = new Set();

// Flèches et signes de l'écran : lus tels quels, ils donneraient « flèche vers le haut »
/** @param {string} texte */
const aPrononcer = texte =>
  texte
    .replace(/[↑↓⟶→⚠⛔]/g, ' ')
    .replace(/\s*[·–—]\s*/g, ', ')
    .replace(/\s+/g, ' ')
    .trim();

/** @param {string} texte */
function dire(texte) {
  const s = synthese();
  if (!s) return;
  // la consigne du moment remplace la précédente : une file d'attente ferait parler en retard
  if (s.speaking || s.pending) s.cancel();
  const phrase = new SpeechSynthesisUtterance(aPrononcer(texte));
  phrase.lang = 'fr-FR';
  const voix = s.getVoices().filter(v => /^fr/i.test(v.lang));
  phrase.voice = voix.find(v => v.localService) ?? voix[0] ?? null;
  s.speak(phrase);
}

/**
 * Dit la phrase, si la voix est activée et si elle ne l'a pas déjà été.
 * @param {string} cle
 * @param {string} texte
 * @returns {boolean} true si elle vient d'être dite
 */
export function annoncer(cle, texte) {
  if (!REGLAGES.voix || dites.has(cle)) return false;
  dites.add(cle);
  dire(texte);
  return true;
}
/** La phrase pourra être redite, si la situation revient (GPS perdu de nouveau). @param {string[]} cles */
export const reArmer = (...cles) => cles.forEach(c => dites.delete(c));
/** Nouveau trajet : tout est à dire. */
export const oublierAnnonces = () => dites.clear();
export const taire = () => synthese()?.cancel();

/** À appeler pendant un appui : sans cela, l'iPhone refuse la première phrase. */
function amorcerVoix() {
  const s = synthese();
  if (!s || s.speaking) return;
  const silence = new SpeechSynthesisUtterance(' ');
  silence.volume = 0;
  s.speak(silence);
}
function afficherVoix() {
  const oui = !!REGLAGES.voix;
  $('#sVoix').checked = oui;
  $('#gVoix').textContent = oui ? '🔊 Voix' : '🔇 Voix';
  $('#gVoix').setAttribute('aria-pressed', String(oui));
}
/** @param {boolean} oui */
function changerVoix(oui) {
  REGLAGES.voix = oui;
  ecrire('tvi3.set', REGLAGES);
  afficherVoix();
  if (!oui) taire();
  else {
    dire('Guidage à la voix activé');
    avertir('Voix activée : vérifiez le volume');
  }
}
// Réglages lus : bouton et case à jour (js/demarrage.js)
export function preparerVoix() {
  afficherVoix();
  // voix activée un autre jour : le premier appui de cette ouverture (« Guider » le plus souvent) l'amorce
  if (REGLAGES.voix) document.addEventListener('click', amorcerVoix, { once: true, capture: true });
}
export function initialiserVoix() {
  const possible = !!synthese();
  $('#gVoix').hidden = !possible;
  $('#sVoix').disabled = !possible;
  $('#gVoix').onclick = () => changerVoix(!REGLAGES.voix);
  $('#sVoix').onchange = (/** @type {any} */ e) => changerVoix(e.target.checked);
}
