/*
 * Vue 3D : réglages et petites fonctions communes à ses morceaux (js/vue3d/).
 */
import { $ } from '../base/outils.js';
import { heureParis } from '../base/temps.js';
import { TRAJET, VUE_TRAJET } from '../trajet/trace.js';
export let fond3d = null,
  chargement3d = null, // chargement en cours : un deuxième appui sur « 3D » attend le même chargement
  camera3dGardee = null; // position de la caméra gardée entre deux ouvertures
/* Qualité de la 3D sur téléphone : si l'appli s'est arrêtée net avec la 3D ouverte (mémoire saturée,
 * Safari recharge la page), CLE_3D_OUVERTE est resté posé : la 3D passe alors en version légère pour de bon. */
export const CLE_QUALITE_3D = 'tvi3.q3',
  CLE_3D_OUVERTE = 'tvi3.q3run';
// Position du soleil à Val d'Isère : [azimut depuis le nord vers l'est, hauteur], en degrés.
// d = jour « AAAA-MM-JJ », m = minutes depuis minuit, heure de Paris. Formules courtes (précision ≈ 1°).
export function positionSoleil(d, m) {
  const R0 = Math.PI / 180,
    D = heureParis(d, m * 60) / 864e5 - 10957.5, // jours depuis le 1er janvier 2000 à midi
    g = (357.529 + 0.98560028 * D) * R0,
    L = (280.459 + 0.98564736 * D + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * R0,
    e = (23.439 - 0.00000036 * D) * R0,
    ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L)),
    dec = Math.asin(Math.sin(e) * Math.sin(L)),
    gmst = (((18.697374558 + 24.06570982441908 * D) % 24) + 24) % 24,
    H = (gmst * 15 + 6.95) * R0 - ra,
    la = 45.45 * R0;
  const el = Math.asin(Math.sin(la) * Math.sin(dec) + Math.cos(la) * Math.cos(dec) * Math.cos(H)),
    az = Math.atan2(-Math.sin(H), Math.tan(dec) * Math.cos(la) - Math.sin(la) * Math.cos(H));
  return [(((az / R0) % 360) + 360) % 360, el / R0];
}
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
