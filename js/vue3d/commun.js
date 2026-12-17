/*
 * Vue 3D : réglages et petites fonctions communes à ses morceaux (js/vue3d/).
 */
import { $ } from '../base/outils.js';
import { TRAJET, VUE_TRAJET } from '../trajet/trace.js';
export let fond3d = null,
  chargement3d = null, // chargement en cours : un deuxième appui sur « 3D » attend le même chargement
  camera3dGardee = null; // position de la caméra gardée entre deux ouvertures
/* Qualité de la 3D sur téléphone : si l'appli s'est arrêtée net avec la 3D ouverte (mémoire saturée,
 * Safari recharge la page), CLE_3D_OUVERTE est resté posé : la 3D passe alors en version légère pour de bon. */
export const CLE_QUALITE_3D = 'tvi3.q3',
  CLE_3D_OUVERTE = 'tvi3.q3run';
export const message3d = t => {
  const m = $('#msg3d');
  m.textContent = t || '';
  m.style.display = t ? 'flex' : 'none';
};
export const SOMMETS_3D = [
  'Grande Motte',
  'Rocher de Bellevarde',
  'La Tovière',
  "L'Aiguille Percée",
  'Pointe du Montet',
  'Tsanteleina',
  'Aiguille de la Grande Sassière',
  'Mont Pourri',
  'Dôme de la Sache',
  'Pointe de Fresse'
];
// un itinéraire affiché qu'on peut survoler (au moins une étape avec un tracé)
export const survolPossible = () => !!(TRAJET && VUE_TRAJET && VUE_TRAJET.steps.some(s => s.pts && s.pts.length >= 4));
// vitesse du survol, gardée pour le survol suivant
export let VITESSE_SURVOL = 1;
export const texteVitesseSurvol = () => {
  $('#flyS').textContent = '×' + VITESSE_SURVOL;
  $('#flyS').setAttribute('aria-label', `Vitesse du survol : fois ${VITESSE_SURVOL}, toucher pour changer`);
};

// modifiées depuis d'autres fichiers (un import ne peut pas être réaffecté)
export const changerFond3d = v => (fond3d = v);
export const changerChargement3d = v => (chargement3d = v);
export const changerCamera3dGardee = v => (camera3dGardee = v);
export const changerVITESSE_SURVOL = v => (VITESSE_SURVOL = v);
