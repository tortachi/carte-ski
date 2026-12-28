// @ts-check
/*
 * Boussole de la carte : tourne la carte selon la direction où regarde le téléphone (capteurs d'orientation),
 * ou remet le nord en haut. L'aiguille du bouton pointe toujours le nord à l'écran. Un tour de deux doigts sur la
 * carte arrête le suivi du téléphone : la rotation reste celle que vous avez faite.
 */
import { ecouter } from '../base/evenements.js';
import { $, avertir } from '../base/outils.js';
import { rotation, tournerCarte } from './deplacement.js';

const bouton = $('#bBou'),
  aiguille = $('#bBouAig');
let actif = false,
  cible = 0,
  lissee = 0,
  plan = 0,
  recu = false,
  attente = 0;

// cap du haut du téléphone, en degrés depuis le nord (sens horaire), ou null si le capteur ne le donne pas
/** @type {(e: any) => number | null} */
function capDe(e) {
  if (typeof e.webkitCompassHeading === 'number' && e.webkitCompassHeading >= 0) return e.webkitCompassHeading;
  if (e.absolute && typeof e.alpha === 'number') return (360 - e.alpha + 360) % 360;
  return null;
}
/** @type {(e: Event) => void} */
function surOrientation(e) {
  const cap = capDe(e);
  if (cap === null) return;
  recu = true;
  // le nord doit rester en haut quand on regarde vers le nord : la carte tourne de −cap
  cible = (360 - cap) % 360;
  if (!plan) plan = requestAnimationFrame(suivre);
}
// suit la cible en lissant les petites secousses du capteur ; on passe par le plus court chemin autour du cercle
function suivre() {
  plan = 0;
  const ecart = ((cible - lissee + 540) % 360) - 180;
  lissee = (lissee + ecart * 0.35 + 360) % 360;
  if (Math.abs(ecart) < 0.5) return;
  tournerCarte(lissee);
  plan = requestAnimationFrame(suivre);
}
function miseAJour() {
  bouton.setAttribute('aria-pressed', String(actif));
  aiguille.setAttribute('transform', `rotate(${rotation.toFixed(1)} 12 12)`);
}
/** @type {(remettreNord?: boolean) => void} */
function arreter(remettreNord) {
  actif = false;
  window.removeEventListener('deviceorientation', surOrientation);
  window.removeEventListener('deviceorientationabsolute', surOrientation);
  clearTimeout(attente);
  if (plan) cancelAnimationFrame(plan);
  plan = 0;
  if (remettreNord) tournerCarte(0);
  miseAJour();
}
async function demarrer() {
  try {
    // iPhone : l'autorisation des capteurs se demande à partir d'un toucher, donc ici, dans le clic
    if (typeof DeviceOrientationEvent === 'undefined') throw new Error('capteurs absents');
    if (
      /** @type {any} */ (DeviceOrientationEvent).requestPermission &&
      (await /** @type {any} */ (DeviceOrientationEvent).requestPermission()) === 'denied'
    ) {
      avertir('Boussole refusée : autorisez les capteurs de mouvement pour ce site');
      return;
    }
  } catch {
    avertir('Boussole indisponible sur cet appareil');
    return;
  }
  actif = true;
  recu = false;
  lissee = rotation;
  window.addEventListener('deviceorientation', surOrientation);
  window.addEventListener('deviceorientationabsolute', surOrientation);
  attente = setTimeout(() => {
    if (recu) return;
    arreter(true);
    avertir('Boussole indisponible : le téléphone ne donne pas sa direction');
  }, 3000);
  miseAJour();
}
// clic : boussole active → arrêt et nord en haut ; carte tournée à la main → nord en haut ; sinon → boussole
bouton.addEventListener('click', () => {
  if (actif) arreter(true);
  else if (Math.round(rotation) % 360 !== 0) tournerCarte(0);
  else demarrer();
});
// un tour de deux doigts sur la carte : c'est à vous de tourner, la boussole s'arrête
ecouter('rotation-main', () => {
  if (actif) arreter(false);
});
// la carte a tourné (boussole, doigts, nord) : l'aiguille suit
ecouter('carte-vue', miseAJour);
miseAJour();
