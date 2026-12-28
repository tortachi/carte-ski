// @ts-check
/*
 * Boutons « État des pistes » de la carte, du plan schématique et de la vue 3D : à l'heure choisie, les pistes sans
 * remontée ouverte pour y accéder sont grisées en pointillé. Un seul état pour les trois vues. Calcul dans
 * js/logique/etat-pistes.js ; heures de la saison dans js/base/saison.js (estimation, pas l'état en direct).
 */
import { FERMETURES, OUVERTURE } from '../base/constantes.js';
import { SAISON } from '../base/saison.js';
import { ecouter } from '../base/evenements.js';
import { avertir, enMinutes, heureTexte } from '../base/outils.js';
import { minutesMaintenant } from '../base/temps.js';
import { PISTES, REGLAGES, REMONTEES, VUE_3D } from '../etat.js';
import { pistesSupposees } from '../logique/etat-pistes.js';
import { reseau } from '../trajet/calcul.js';

const FERMETURE_PAR_DEFAUT = enMinutes(SAISON.fermeture);
/** @type {NodeListOf<HTMLButtonElement>} */
const boutons = document.querySelectorAll('[data-etat]');
/** @type {NodeListOf<HTMLInputElement>} */
const heures = document.querySelectorAll('[data-etat-heure]');

let actif = false,
  minutes = 0,
  seq = 0; // numéro du dernier calcul : un calcul plus ancien qui finit après lui ne compte plus
/** Pistes supposées fermées à l'heure choisie (identifiants) ; vide si le bouton est éteint. @type {Set<string>} */
export let pistesFermees = new Set();

/** Marque les pistes fermées sur la carte et le plan ; rappelé quand le plan vient d'être recréé. */
export function appliquerEtatPistes() {
  document
    .querySelectorAll('#map .piste[data-id], #vsch .sp[data-id]')
    .forEach(g => g.classList.toggle('ferme-sup', pistesFermees.has(/** @type {any} */ (g).dataset.id)));
}

function montrerBoutons() {
  boutons.forEach(b => b.setAttribute('aria-pressed', String(actif)));
  heures.forEach(h => {
    h.value = heureTexte(minutes);
    /** @type {HTMLElement} */ (h.closest('label')).hidden = !actif;
  });
}

async function calculer() {
  const n = ++seq;
  const G = actif ? await reseau().catch(() => /** @type {null} */ (null)) : null;
  if (n !== seq) return;
  pistesFermees = new Set();
  if (G) {
    const ouvertes = pistesSupposees(
      G,
      REMONTEES.map(r => r.id),
      minutes,
      {
        ouverture: OUVERTURE,
        fermeture: FERMETURE_PAR_DEFAUT,
        fermetures: new Map([...FERMETURES].map(([id, h]) => [id, h + REGLAGES.tard])),
        masquees: new Set(REMONTEES.filter(r => r.hide).map(r => r.id))
      }
    );
    pistesFermees = new Set(PISTES.filter((p, i) => !ouvertes.has(i)).map(p => p.id));
  } else if (actif) {
    // sans le réseau de pistes, tout paraîtrait ouvert : on l'éteint et on le dit
    actif = false;
    avertir("L'état des pistes n'a pas pu se charger : connectez-vous au réseau, puis réessayez");
  }
  montrerBoutons();
  appliquerEtatPistes();
  if (VUE_3D) VUE_3D.paint();
}

// un réglage des fermetures a changé : les pistes grisées suivent
ecouter('heure-limite', () => actif && calculer());

// Boutons et heures des trois vues (posés une fois par initialiserEtatPistes(), appelée par js/main.js)
export function initialiserEtatPistes() {
  boutons.forEach(b => {
    b.onclick = () => {
      actif = !actif;
      if (actif) {
        minutes = minutesMaintenant();
        avertir('En gris : pistes sans remontée ouverte à cette heure, d’après les horaires habituels');
      }
      montrerBoutons();
      calculer();
    };
  });
  heures.forEach(h => {
    h.onchange = () => {
      minutes = enMinutes(h.value) ?? minutesMaintenant();
      montrerBoutons();
      calculer();
    };
  });
}
