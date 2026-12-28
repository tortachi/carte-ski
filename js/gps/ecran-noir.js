// @ts-check
/*
 * Écran noir pendant l'enregistrement : l'écran doit rester allumé pour que le GPS suive la trace (limite d'une page
 * web), mais un pixel noir ne consomme presque rien sur un écran OLED. Les appuis dans la poche ne font rien : il faut
 * maintenir le bouton (ou SOS). L'alerte de retour, ou l'arrêt du GPS, rallume l'écran tout seul.
 */
import { ecouter } from '../base/evenements.js';
import { $, dureeTexte, heureTexte } from '../base/outils.js';
import { minutesMaintenant } from '../base/temps.js';
import { afficherEcran } from '../ecrans/navigation.js';
import { DERNIERE_POSITION } from '../etat.js';
import { ENREGISTREMENT } from './suivi.js';

const MAINTIEN = 1500; // durée de l'appui qui rallume (ms) ; même durée que l'animation de css/ecran-noir.css
const GPS_MUET = 120e3; // sans position depuis plus de 2 minutes : c'est écrit sur l'écran noir
/** @type {ReturnType<typeof setInterval> | undefined} */
let minuterieHeure;
/** @type {ReturnType<typeof setTimeout> | undefined} */
let minuterieAppui;
let couleurBarre = ''; // couleur de la barre du téléphone avant l'écran noir

/* Appli rechargée par Safari dans la poche : l'enregistrement reprend seul (gps/suivi.js), l'écran noir aussi. Sans cela,
 * l'écran se rallumait et un appui involontaire pouvait arrêter la trace. sessionStorage : oublié avec l'onglet. */
const CLE_NOIR = 'tvi3.noir';
let aReprendre = false;
try {
  aReprendre = sessionStorage.getItem(CLE_NOIR) === '1';
  sessionStorage.removeItem(CLE_NOIR); // ne sert qu'une fois : jamais pour une trace démarrée plus tard
} catch (e) {}
/** @type {(on: boolean) => void} */
function retenir(on) {
  try {
    if (on) sessionStorage.setItem(CLE_NOIR, '1');
    else sessionStorage.removeItem(CLE_NOIR);
  } catch (e) {} // stockage refusé : l'écran noir marche, sans revenir après un rechargement
}

const ouvert = () => $('#noir').classList.contains('on');
/** N'écrit que ce qui change. @type {(id: string, t: string) => void} */
const ecrireTexte = (id, t) => {
  if ($(id).textContent !== t) $(id).textContent = t;
};
function actualiser() {
  const age = DERNIERE_POSITION ? Date.now() - DERNIERE_POSITION.t : Infinity,
    retour = $('#retPill');
  ecrireTexte('#noirHeure', heureTexte(minutesMaintenant()));
  ecrireTexte(
    '#noirEtat',
    age <= GPS_MUET
      ? 'Trace en cours'
      : age === Infinity
        ? '⚠ En attente du GPS'
        : `⚠ Pas de GPS depuis ${dureeTexte(age / 1000)}`
  );
  ecrireTexte('#noirRetour', retour.hidden ? '' : retour.textContent);
}
function relacher() {
  clearTimeout(minuterieAppui);
  for (const b of $('#noir').querySelectorAll('.appui')) b.classList.remove('appui');
}
export function ouvrirEcranNoir() {
  if (!ENREGISTREMENT) return;
  actualiser();
  $('#noir').classList.add('on');
}
export const fermerEcranNoir = () => $('#noir').classList.remove('on');

// Ouvert ou fermé par n'importe quel chemin (bouton, Échap, geste « retour ») : minuterie et barre du haut suivent
/** @type {(on: boolean) => void} */
function suivreOuverture(on) {
  relacher();
  retenir(on);
  clearInterval(minuterieHeure);
  const barre = document.querySelector('meta[name="theme-color"]');
  if (on) {
    minuterieHeure = setInterval(actualiser, 10e3);
    couleurBarre = barre.getAttribute('content');
    barre.setAttribute('content', '#000000');
  } else barre.setAttribute('content', couleurBarre);
}
// Bouton de l'écran noir : agit seulement après un appui maintenu
/** @type {(b: HTMLElement, action: () => void) => void} */
function maintenir(b, action) {
  b.addEventListener('pointerdown', () => {
    relacher();
    b.classList.add('appui');
    minuterieAppui = setTimeout(action, MAINTIEN);
  });
  for (const e of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(e, relacher);
  // clavier ou lecteur d'écran : pas d'appui maintenu possible, et pas d'appui involontaire à craindre
  b.addEventListener('click', (/** @type {MouseEvent} */ e) => e.detail === 0 && action());
}
ecouter('alerte-retour', fermerEcranNoir);
ecouter('gps-arret', fermerEcranNoir);
ecouter('trace-en-cours', (/** @type {boolean} */ reprise) => {
  if (!reprise || !aReprendre) return;
  aReprendre = false;
  ouvrirEcranNoir();
});
// Écran noir : boutons (posés une fois par initialiserEcranNoir(), appelée par js/main.js)
export function initialiserEcranNoir() {
  const x = $('#noirX');
  $('#noirBtn').onclick = ouvrirEcranNoir;
  maintenir(x, fermerEcranNoir);
  maintenir($('#noirSos'), () => {
    fermerEcranNoir();
    afficherEcran('vSos');
  });
  // appui long : ni menu ni sélection de texte
  $('#noir').addEventListener('contextmenu', (/** @type {Event} */ e) => e.preventDefault());
  let avant = false;
  new MutationObserver(() => {
    if (avant !== ouvert()) suivreOuverture((avant = !avant));
  }).observe($('#noir'), {
    attributes: true,
    attributeFilter: ['class']
  });
}
