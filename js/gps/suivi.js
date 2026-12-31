// @ts-check
/*
 * GPS : position sur la carte, enregistrement de la trace du jour (par lots), écran allumé.
 */
import { projeter } from '../base/constantes.js';
import { ecouter, signaler } from '../base/evenements.js';
import { $, avertir, brut, EST_IOS, GPS_DISPONIBLE, html } from '../base/outils.js';
import { ecrire, lire } from '../base/stockage.js';
import { aujourdhui, DECALAGE_ESSAI } from '../base/temps.js';
import { ajusterIcones, centrerSur, suivreSurCarte, zoom } from '../carte/deplacement.js';
import { montrerPanneau } from '../carte/panneau.js';
import { altitudeEn, ALTITUDES } from '../carte/relief.js';
import { qualifierPositionGps, validerPositionGps } from '../logique/gps.js';
import {
  CARTE_HAUTEUR,
  CARTE_LARGEUR,
  CARTE_X,
  CARTE_Y,
  changerMA_POSITION,
  DERNIERE_POSITION,
  GUIDAGE,
  MA_POSITION,
  REGLAGES,
  reprendrePosition,
  VUE_3D
} from '../etat.js';
import {
  CLE_ENREGISTREMENT,
  ecrireTrace,
  ecrireFileTrace,
  supprimerTrace,
  oublierTrace,
  lireTraceStockee,
  lireTrace,
  ajouterPoint,
  reinitialiserDernierPoint
} from './trace-stockage.js';

/*
 * Position GPS, enregistrement des journées, partage d'un point, guidage pas à pas,
 * alerte « il est temps de rentrer » et écran SOS.
 */
/* ================= GPS ================= */
// où autoriser la position sur iPhone (même chemin pour Safari et la carte installée sur l'écran d'accueil)
export const AIDE_GPS = EST_IOS
  ? "Réglages › Confidentialité et sécurité › Service de localisation › Sites web Safari : « Lorsque l'app est active »"
  : 'les réglages du navigateur, rubrique Autorisations du site › Position';
/** @type {number | null} */
export let suiviGps = null;
/** @type {any} */
let verrouEcran = null;
export let ENREGISTREMENT = false,
  premiereFix = true,
  GPS_REFUSE = false,
  GPS_QUALITE = qualifierPositionGps(null, Date.now()),
  dernierAvisGps = 0;
export function dessinerPosition() {
  const g = $('#gMe');
  if (!MA_POSITION) {
    g.innerHTML = '';
    return;
  }
  // le point est créé une fois, puis seulement déplacé : le recréer à chaque position obligeait à régler de nouveau la
  // taille de toutes les icônes de la carte, toutes les secondes et sur tous les écrans (batterie)
  if (!g.firstElementChild) {
    g.innerHTML = html`<circle class="me0" /><g class="ptr"
        ><g class="ic"><circle class="me1" r="8" /></g
      ></g>`;
    ajusterIcones();
  }
  const { x, y, acc } = MA_POSITION,
    [halo, point] = g.children;
  halo.setAttribute('cx', x);
  halo.setAttribute('cy', y);
  halo.setAttribute('r', String(Math.max(1, acc / 10)));
  point.setAttribute('transform', `translate(${x} ${y})`);
  if (VUE_3D && VUE_3D.me) VUE_3D.me(MA_POSITION.x, MA_POSITION.y);
}
// GPS en précision maximale, ou allégé à l'immobilité (carte ouverte, sans enregistrement ni guidage)
/** @type {[number, number] | null} */
let dernierPointFixe = null;
let precisionAllegee = false,
  dernierDeplacement = 0;
/** @type {(e: GeolocationPositionError) => void} */
function erreurGps(e) {
  if (e.code === 1) {
    GPS_REFUSE = true;
    avertir('Localisation refusée : autorisez-la dans ' + AIDE_GPS);
    // enregistrement en cours : on garde ce qui a été enregistré et on rend l'écran à sa veille normale
    ENREGISTREMENT = false;
    ecrire(CLE_ENREGISTREMENT, '');
    ecrireTrace();
    liberEcran();
    majBoutonsTrace();
    arreterGps();
    return;
  }
  if (Date.now() - dernierAvisGps > 120000) {
    dernierAvisGps = Date.now();
    avertir('Position indisponible pour le moment');
  }
  changerMA_POSITION(null);
  dessinerPosition();
  signaler('position');
}
// (re)lance la surveillance : précise, ou allégée (une position plus ancienne est acceptée)
/** @type {(precise: boolean) => void} */
function regler(precise) {
  if (suiviGps !== null) navigator.geolocation.clearWatch(suiviGps);
  suiviGps = navigator.geolocation.watchPosition(nouvellePosition, erreurGps, {
    enableHighAccuracy: precise,
    maximumAge: precise ? 3000 : 30000,
    timeout: 30000
  });
  precisionAllegee = !precise;
}
// revient en précision maximale dès qu'un enregistrement ou un guidage en a besoin
const precisionMaximale = () => precisionAllegee && !REGLAGES.eco && regler(true);
// Écran SOS : toujours la meilleure précision, même immobile ou en mode éco (la position est donnée aux secours)
const sosAffiche = () => $('#vSos').classList.contains('on');
export function gpsPourSecours() {
  demarrerGps();
  if (precisionAllegee) regler(true);
}
// après deux minutes sans bouger de plus de 15 m : allégée ; au premier déplacement : précise
// Une position imprécise saute sur place : elle doit bouger de plus que sa précision (150 m au plus) pour compter
/** @type {(x: number, y: number, acc: number | null) => void} */
function suivreMouvement(x, y, acc) {
  const now = Date.now(),
    seuil = Math.max(15, Math.min(150, acc ?? 0)),
    // 1 unité de la carte = 10 m
    immobile = !!dernierPointFixe && Math.hypot(x - dernierPointFixe[0], y - dernierPointFixe[1]) * 10 <= seuil;
  if (!immobile) {
    dernierPointFixe = [x, y];
    dernierDeplacement = now;
    precisionMaximale();
  } else if (
    !precisionAllegee &&
    !REGLAGES.eco &&
    !ENREGISTREMENT &&
    !GUIDAGE &&
    !sosAffiche() &&
    now - dernierDeplacement > 120000
  )
    regler(false);
}
export function demarrerGps() {
  if (suiviGps !== null) return precisionMaximale();
  $('#bGps').style.color = '#1a73e8';
  premiereFix = true;
  GPS_QUALITE = qualifierPositionGps(null, Date.now());
  dernierPointFixe = null;
  regler(!REGLAGES.eco);
}
export function arreterGps() {
  if (ENREGISTREMENT) return;
  signaler('gps-arret');
  if (suiviGps !== null) navigator.geolocation.clearWatch(suiviGps);
  suiviGps = null;
  GPS_QUALITE = qualifierPositionGps(null, Date.now());
  $('#bGps').style.color = '';
  changerMA_POSITION(null);
  dessinerPosition();
}
/** @type {(pos: GeolocationPosition) => void} */
function nouvellePosition(pos) {
  GPS_REFUSE = false;
  const c = pos.coords;
  const now = Date.now();
  const position = validerPositionGps(
    {
      latitude: c.latitude,
      longitude: c.longitude,
      altitude: c.altitude,
      accuracy: c.accuracy,
      altitudeAccuracy: c.altitudeAccuracy,
      timestamp: pos.timestamp
    },
    now
  );
  if (!position) {
    GPS_QUALITE = {
      niveau: 'ancienne',
      ageMs: Infinity,
      message: 'Position GPS invalide ou trop ancienne'
    };
    changerMA_POSITION(null);
    dessinerPosition();
    signaler('position');
    return;
  }
  GPS_QUALITE = qualifierPositionGps(position, now);
  const [x, y] = projeter(c.longitude, c.latitude);
  suivreMouvement(x, y, position.accuracy);
  changerMA_POSITION({
    x,
    y,
    lat: position.latitude,
    lon: position.longitude,
    acc: position.accuracy,
    t: position.timestamp
  });
  dessinerPosition();
  if (premiereFix) {
    premiereFix = false;
    if (x < CARTE_X || x > CARTE_X + CARTE_LARGEUR || y < CARTE_Y || y > CARTE_Y + CARTE_HAUTEUR)
      avertir('Vous êtes en dehors du domaine skiable');
    else if ($('#vMap').classList.contains('on')) suivreSurCarte(x, y);
  }
  if (ENREGISTREMENT) ajouterPoint(pos);
  // guidage pas à pas, alerte de retour (gps/guidage.js, gps/alerte-retour.js)
  signaler('position');
}
function ficheMaPosition() {
  if (!MA_POSITION) return;
  const precision =
    MA_POSITION.acc === null || !Number.isFinite(MA_POSITION.acc)
      ? 'Précision inconnue'
      : `Précision ± ${Math.round(MA_POSITION.acc)} m`;
  $('#sheetBody').innerHTML = html`<h3><span class="bg-gps badge">GPS</span>Ma position</h3>
    <div class="meta">
      ${precision} · ${GPS_QUALITE.message}
      ${ALTITUDES ? ' · altitude ≈ ' + Math.round(altitudeEn(MA_POSITION.x, MA_POSITION.y)) + ' m' : ''}
    </div>
    <p class="small">
      ${
        GPS_QUALITE.niveau === 'bonne'
          ? 'Position récente et assez précise pour démarrer ou guider un trajet.'
          : GPS_QUALITE.niveau === 'acceptable'
            ? 'Position utilisable, mais pas très précise : vérifiez qu’elle tombe sur la bonne piste.'
            : 'Position insuffisante : choisissez un village ou une remontée avant de partir.'
      }
    </p>
    <div class="row">
      <button class="btn ghost" data-tact="rdv" data-id="me">Envoyer ma position à l'autre</button
      ><button class="btn ghost" data-act="mesave">Enregistrer ce point</button
      >${ENREGISTREMENT ? '' : brut('<button class="btn ghost" data-act="gpsoff">Arrêter le GPS</button>')}
    </div>`;
  montrerPanneau('me');
}
export {
  CLE_ENREGISTREMENT,
  ecrireTrace,
  ecrireFileTrace,
  supprimerTrace,
  oublierTrace,
  lireTraceStockee,
  lireTrace,
  ajouterPoint
};
// libellé du bouton d'enregistrement de la carte selon qu'une trace est en cours
export function majBoutonsTrace() {
  const m = $('#trkMap');
  m.textContent = ENREGISTREMENT ? '■ Arrêter la trace' : '● Trace';
  m.setAttribute('aria-pressed', String(ENREGISTREMENT));
  $('#noirBtn').hidden = !ENREGISTREMENT; // écran noir : gps/ecran-noir.js
}
/** @type {(resumed?: boolean) => Promise<void>} */
export async function demarrerEnregistrement(resumed) {
  demarrerGps();
  ENREGISTREMENT = true;
  reinitialiserDernierPoint();
  ecrire(CLE_ENREGISTREMENT, aujourdhui());
  majBoutonsTrace();
  await garderEcranAllume();
  avertir(
    resumed
      ? "Enregistrement GPS repris après la réouverture de l'appli"
      : REGLAGES.eco
        ? "Enregistrement démarré en économie de batterie : gardez l'écran allumé"
        : "Enregistrement démarré : gardez l'écran allumé, ou touchez « Écran noir »"
  );
  signaler('trace-en-cours', !!resumed);
}
// au démarrage : reprend l'enregistrement du jour s'il n'avait pas été arrêté
export function reprendreEnregistrement() {
  const d = lire(CLE_ENREGISTREMENT, '');
  if (!d) return;
  if (GPS_DISPONIBLE && !GPS_REFUSE && !DECALAGE_ESSAI && d === aujourdhui()) demarrerEnregistrement(true);
  else ecrire(CLE_ENREGISTREMENT, '');
}
/* Écran toujours allumé pendant l'enregistrement et le guidage. iOS relâche ce verrou dès que l'appli passe en arrière-plan :
 * on le reprend au retour. Un seul verrou à la fois : en redemander un sans rendre le précédent le laissait
 * actif après « Arrêter » (l'écran ne se mettait plus en veille, batterie vidée). */
let verrouDemande = false; // demande en route : trace et guidage repris ensemble en prenaient deux, dont un jamais rendu
export async function garderEcranAllume() {
  if (!('wakeLock' in navigator) || verrouDemande || (verrouEcran && !verrouEcran.released)) return;
  verrouDemande = true;
  try {
    verrouEcran = await navigator.wakeLock.request('screen');
    liberEcran(); // sans effet, sauf si tout s'est arrêté pendant la demande
  } catch (e) {
  } finally {
    verrouDemande = false;
  }
}
export function liberEcran() {
  if (ENREGISTREMENT || GUIDAGE || signalSos) return; // l'autre en a encore besoin
  try {
    verrouEcran && verrouEcran.release();
  } catch (e) {}
  verrouEcran = null;
}
let signalSos = false; // signal de détresse en cours (ecrans/signal.js)
/** @type {(oui: boolean) => void} */
export function avecEcranAllume(oui) {
  signalSos = oui;
  oui ? garderEcranAllume() : liberEcran();
}
// un seul écouteur pour toute la vie de l'appli (avant, chaque « Démarrer » en ajoutait un de plus)
document.addEventListener('visibilitychange', () => {
  if ((ENREGISTREMENT || GUIDAGE || signalSos) && document.visibilityState === 'visible') garderEcranAllume();
});
/* Dernière position gardée pour le SOS si la page est rechargée (mise à jour, ou iOS qui la ferme pendant l'appel au
 * 112). Dans sessionStorage : elle disparaît avec l'onglet, et n'est ni dans les sauvegardes ni envoyée. */
const CLE_POSITION = 'tvi3.pos';
let positionOubliee = false;
// « Tout effacer » : la position gardée aussi, et elle n'est pas réécrite pendant le rechargement
export function oublierPosition() {
  positionOubliee = true;
  try {
    sessionStorage.removeItem(CLE_POSITION);
  } catch (e) {}
}
function garderPosition() {
  try {
    if (DERNIERE_POSITION && !positionOubliee) sessionStorage.setItem(CLE_POSITION, JSON.stringify(DERNIERE_POSITION));
  } catch (e) {} // stockage refusé : elle reste en mémoire
}
document.addEventListener('visibilitychange', () => document.hidden && garderPosition());
window.addEventListener('pagehide', garderPosition);
try {
  const p = JSON.parse(sessionStorage.getItem(CLE_POSITION)),
    nombres = p && [p.x, p.y, p.t].every(Number.isFinite) && (p.acc === null || Number.isFinite(p.acc));
  if (nombres && Math.abs(Date.now() - p.t) < 12 * 3600e3) reprendrePosition(p);
} catch (e) {} // rien de gardé, ou illisible
// mode éco : la haute précision demandée par l'écran SOS s'arrête quand on le quitte
ecouter('ecran', pv => {
  if (pv !== 'vSos' && REGLAGES.eco && suiviGps !== null && !precisionAllegee) regler(false);
});

// modifiées depuis d'autres fichiers (un import ne peut pas être réaffecté)
/** @type {(v: boolean) => void} */
export const changerENREGISTREMENT = v => (ENREGISTREMENT = v);
/** @type {(v: number | null) => void} */
export const changerSuiviGps = v => (suiviGps = v);
/** @type {(v: boolean) => void} */
export const changerGPS_REFUSE = v => (GPS_REFUSE = v);
// toucher le point bleu de la carte ouvre la fiche « Ma position »
ecouter('fiche', id => id === 'me' && ficheMaPosition());
// Suivi GPS : bouton d'activation (posé une fois par initialiserSuivi(), appelée par js/main.js)
export function initialiserSuivi() {
  $('#bGps').onclick = () => {
    if (suiviGps === null) demarrerGps();
    else if (MA_POSITION) centrerSur(MA_POSITION.x, MA_POSITION.y, Math.max(zoom, 5));
    else avertir('Recherche de la position…');
  };
}
