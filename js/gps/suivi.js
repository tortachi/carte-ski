/*
 * GPS : position sur la carte, enregistrement de la trace du jour (par lots), écran allumé.
 */
import { projeter } from '../base/constantes.js';
import { ecouter, signaler } from '../base/evenements.js';
import { $, avertir, brut, EST_IOS, GPS_DISPONIBLE, html, tableau } from '../base/outils.js';
import { ecrire, lire, supprimer, surGrosErreur } from '../base/stockage.js';
import { aujourdhui, DECALAGE_ESSAI, secondesDe } from '../base/temps.js';
import { ajusterIcones, centrerSur, suivreSurCarte, zoom } from '../carte/deplacement.js';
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
/*
 * Position GPS, enregistrement des journées, partage d'un point, guidage pas à pas,
 * alerte « il est temps de rentrer » et écran SOS.
 */
/* ================= GPS ================= */
// où autoriser la position sur iPhone (même chemin pour Safari et la carte installée sur l'écran d'accueil)
export const AIDE_GPS = EST_IOS
  ? "Réglages › Confidentialité et sécurité › Service de localisation › Sites web Safari : « Lorsque l'app est active »"
  : 'les réglages du navigateur, rubrique Autorisations du site › Position';
export let suiviGps = null,
  ENREGISTREMENT = false,
  verrouEcran = null,
  dernierPoint = null,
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
  g.innerHTML = html`<circle
      class="me0"
      cx="${MA_POSITION.x}"
      cy="${MA_POSITION.y}"
      r="${Math.max(1, MA_POSITION.acc / 10)}"
    /><g transform="translate(${MA_POSITION.x} ${MA_POSITION.y})" class="ptr"
      ><g class="ic"><circle class="me1" r="8" /></g
    ></g>`;
  ajusterIcones();
  if (VUE_3D && VUE_3D.me) VUE_3D.me(MA_POSITION.x, MA_POSITION.y);
}
// GPS en précision maximale, ou allégé à l'immobilité (carte ouverte, sans enregistrement ni guidage)
let precisionAllegee = false,
  dernierPointFixe = null,
  dernierDeplacement = 0;
function erreurGps(e) {
  if (e.code === 1) {
    GPS_REFUSE = true;
    avertir('Localisation refusée : autorisez-la dans ' + AIDE_GPS);
    // enregistrement en cours : on garde ce qui a été enregistré et on rend l'écran à sa veille normale
    ENREGISTREMENT = false;
    ecrire(CLE_ENREGISTREMENT, '');
    ecrireTrace();
    liberEcran();
    $('#trkB').textContent = 'Démarrer';
    $('#trkB').classList.add('acc');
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
// après deux minutes sans bouger de plus de 15 m : allégée ; au premier déplacement : précise
function suivreMouvement(x, y) {
  const now = Date.now(),
    immobile = !!dernierPointFixe && Math.hypot(x - dernierPointFixe[0], y - dernierPointFixe[1]) <= 15;
  if (!immobile) {
    dernierPointFixe = [x, y];
    dernierDeplacement = now;
    precisionMaximale();
  } else if (!precisionAllegee && !REGLAGES.eco && !ENREGISTREMENT && !GUIDAGE && now - dernierDeplacement > 120000)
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
  suivreMouvement(x, y);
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
  $('#sheet').classList.add('on');
}
$('#bGps').onclick = () => {
  if (suiviGps === null) demarrerGps();
  else if (MA_POSITION) centrerSur(MA_POSITION.x, MA_POSITION.y, Math.max(zoom, 5));
  else avertir('Recherche de la position…');
};
const cleTrace = d => 'tvi3.trk.' + d;
/* Trace du jour en cours d'enregistrement : gardée en mémoire et écrite dans le stockage par lots
 * (au plus toutes les 30 s, et dès que l'appli passe en arrière-plan ou s'arrête). Réécrire toute la
 * trace à chaque position, comme avant, coûtait de plus en plus cher au fil de la journée (batterie). */
// Deux écritures : la file tvi3.trkq.AAAA-MM-JJ = { k, a } (k = points déjà dans la trace complète, a = les suivants),
// petite, écrite toutes les 15 s dans localStorage (synchrone : elle part même si la page se ferme) ; la trace
// complète tvi3.trk.AAAA-MM-JJ, qui pèse plus lourd, n'est réécrite entière que toutes les 5 min.
const cleFile = d => 'tvi3.trkq.' + d;
let traceEnMemoire = null, // { d: jour, a: points, k: points déjà dans la trace complète }
  traceAEcrire = false,
  derniereEcritureTrace = 0,
  derniereConsolidation = 0;
const ECRITURE_TRACE = 15000; // au pire 15 s de points perdus si iOS ferme l'appli brutalement
const CONSOLIDATION_TRACE = 300000;
// « enregistrement en cours aujourd'hui » : gardé pour reprendre si Safari recharge l'appli (arrière-plan,
// manque de mémoire, mise à jour). Contient le jour, pour ne jamais reprendre l'enregistrement de la veille.
export const CLE_ENREGISTREMENT = 'tvi3.rec';
const memPleine = () => {
  if (!ecrireTrace.warned) {
    ecrireTrace.warned = 1;
    avertir('Mémoire du téléphone pleine : supprimez une ancienne journée GPS dans Séjour', true);
  }
};
// écriture dans IndexedDB refusée plus tard (elle se fait en différé) : même avertissement
surGrosErreur(memPleine);
// trace complète du jour, réécrite entière ; la file d'attente est alors retirée
export function ecrireTrace() {
  if (!traceEnMemoire || traceEnMemoire.k === traceEnMemoire.a.length) return true;
  const { d, a } = traceEnMemoire;
  if (!ecrire(cleTrace(d), a)) {
    memPleine();
    return false;
  }
  supprimer(cleFile(d));
  traceEnMemoire.k = a.length;
  traceAEcrire = false;
  derniereEcritureTrace = derniereConsolidation = Date.now();
  return true;
}
// les derniers points seulement : petit et synchrone, donc sûr quand la page passe en arrière-plan
export function ecrireFileTrace() {
  if (!traceEnMemoire || !traceAEcrire) return true;
  const { d, a, k } = traceEnMemoire;
  if (!ecrire(cleFile(d), { k, a: a.slice(k) })) {
    memPleine();
    return false;
  }
  traceAEcrire = false;
  derniereEcritureTrace = Date.now();
  return true;
}
// efface tout ce qui reste de la trace d'un jour (complète et file d'attente)
export function supprimerTrace(d) {
  oublierTrace(d);
  supprimer(cleTrace(d));
  supprimer(cleFile(d));
}
// après un import : la file de ce jour ne doit plus s'ajouter à la trace importée
export function supprimerFileTrace(d) {
  supprimer(cleFile(d));
}
// oublie la trace en mémoire (après suppression, import ou « Tout effacer ») : relue depuis le stockage
export function oublierTrace(d) {
  if (traceEnMemoire && (!d || traceEnMemoire.d === d)) {
    traceEnMemoire = null;
    traceAEcrire = false;
  }
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) ecrireFileTrace();
});
window.addEventListener('pagehide', ecrireFileTrace);
// trace complète + file d'attente, telles qu'elles sont enregistrées (sans la copie en mémoire)
function lireStockee(d) {
  const valides = s =>
    tableau(s).filter(p => Array.isArray(p) && p.length >= 3 && p.every(v => typeof v === 'number' && isFinite(v)));
  const base = valides(lire(cleTrace(d), []));
  const f = lire(cleFile(d), null);
  // k ne dépasse jamais la trace complète : une file orpheline (écriture interrompue) ne double rien
  if (!f || !Number.isInteger(f.k) || f.k < 0) return { a: base, k: base.length };
  const k = Math.min(f.k, base.length);
  return { a: base.slice(0, k).concat(valides(f.a)), k };
}
export const lireTraceStockee = d => lireStockee(d).a;
export const lireTrace = d => (traceEnMemoire && traceEnMemoire.d === d ? traceEnMemoire.a.slice() : lireStockee(d).a);
export function ajouterPoint(pos) {
  const c = pos.coords;
  if (c.accuracy > 40) return;
  const [x, y] = projeter(c.longitude, c.latitude);
  const sec = secondesDe(pos.timestamp);
  if (
    dernierPoint &&
    ((REGLAGES.eco && sec - dernierPoint[0] < 30) ||
      (Math.hypot(x - dernierPoint[1], y - dernierPoint[2]) * 10 < 6 && sec - dernierPoint[0] < 20))
  )
    return;
  const accuracy = Number.isFinite(c.accuracy) ? Math.round(c.accuracy) : null;
  const p = accuracy === null ? [sec, +x.toFixed(1), +y.toFixed(1)] : [sec, +x.toFixed(1), +y.toFixed(1), accuracy];
  dernierPoint = p;
  const d = aujourdhui();
  if (!traceEnMemoire || traceEnMemoire.d !== d) {
    ecrireTrace(); // changement de jour : on termine d'écrire la trace de la veille
    traceEnMemoire = { d, ...lireStockee(d) };
    derniereConsolidation = 0; // premier point de la journée : trace complète écrite tout de suite
  }
  traceEnMemoire.a.push(p);
  traceAEcrire = true;
  if (Date.now() - derniereConsolidation >= CONSOLIDATION_TRACE) ecrireTrace();
  else if (Date.now() - derniereEcritureTrace >= ECRITURE_TRACE) ecrireFileTrace();
  if (traceEnMemoire.a.length % 5 === 0) signaler('trace-en-cours');
}
export async function demarrerEnregistrement(resumed) {
  demarrerGps();
  ENREGISTREMENT = true;
  dernierPoint = null;
  ecrire(CLE_ENREGISTREMENT, aujourdhui());
  $('#trkB').textContent = 'Arrêter';
  $('#trkB').classList.remove('acc');
  await garderEcranAllume();
  avertir(
    resumed
      ? "Enregistrement GPS repris après la réouverture de l'appli"
      : REGLAGES.eco
        ? "Enregistrement démarré en économie de batterie : gardez l'écran allumé"
        : "Enregistrement démarré : gardez l'écran allumé"
  );
  signaler('trace-en-cours');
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
export async function garderEcranAllume() {
  if (!('wakeLock' in navigator) || (verrouEcran && !verrouEcran.released)) return;
  try {
    verrouEcran = await navigator.wakeLock.request('screen');
    liberEcran(); // sans effet, sauf si tout s'est arrêté pendant la demande
  } catch (e) {}
}
export function liberEcran() {
  if (ENREGISTREMENT || GUIDAGE) return; // l'autre en a encore besoin
  try {
    verrouEcran && verrouEcran.release();
  } catch (e) {}
  verrouEcran = null;
}
// un seul écouteur pour toute la vie de l'appli (avant, chaque « Démarrer » en ajoutait un de plus)
document.addEventListener('visibilitychange', () => {
  if ((ENREGISTREMENT || GUIDAGE) && document.visibilityState === 'visible') garderEcranAllume();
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
// modifiées depuis d'autres fichiers (un import ne peut pas être réaffecté)
export const changerENREGISTREMENT = v => (ENREGISTREMENT = v);
export const changerSuiviGps = v => (suiviGps = v);
export const changerGPS_REFUSE = v => (GPS_REFUSE = v);
// toucher le point bleu de la carte ouvre la fiche « Ma position »
ecouter('fiche', id => id === 'me' && ficheMaPosition());
export const changerGPS_QUALITE = v => (GPS_QUALITE = v);
