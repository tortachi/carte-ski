// @ts-check
/*
 * Démarrage : lecture de data.json et du stockage, puis demarrer() remplit l'état et dessine chaque écran.
 * Lancé en dernier (js/main.js) : tous les modules sont chargés.
 */
import { enregistrerServiceWorker } from './appli/mise-a-jour.js';
import { ouvreSurAujourdhui, preparerAujourdhui } from './aujourdhui/ecran.js';
import { lireRendezVousRecu } from './aujourdhui/rendez-vous.js';
import { noterErreur } from './base/erreurs.js';
import { $, afficherErreur, avertir, carteSvg, EN_LIGNE_HTTPS, GPS_DISPONIBLE, html } from './base/outils.js';
import { ouvrirStockage, surRefus } from './base/stockage.js';
import { chargerLeReste } from './carte/a-la-demande.js';
import { afficherCalques } from './carte/calques.js';
import { centrerSur } from './carte/deplacement.js';
import { dessiner } from './carte/dessin.js';
import { dessinerFond } from './carte/fonds.js';
import { altitudes } from './carte/relief.js';
import { lectureDonnees } from './donnees/lire-donnees.js';
import { ouvrirRaccourci } from './donnees/raccourcis.js';
import { preparerAffaires } from './ecrans/affaires.js';
import { afficherListe } from './ecrans/chercher.js';
import { afficherSejour } from './ecrans/reglages.js';
import { remplirEtat } from './etat.js';
import { preparerVoix } from './gps/voix.js';
import { lireJourneeRecue } from './trajet/journee-donnees.js';
import { lirePointPartage } from './gps/partage.js';
import { reprendreGuidage } from './gps/reprise-guidage.js';
import { reprendreEnregistrement } from './gps/suivi.js';
import { afficherMeteo, chargerMeteo, METEO, telechargerMeteo } from './meteo/meteo.js';
import { decorerCarte } from './ouvertures/carte-ouvertures.js';
import { telechargerAvalanche } from './meteo/avalanche.js';
import { telechargerOuvertures } from './ouvertures/recuperation.js';
import { reseauOuNul } from './trajet/calcul.js';
import { preparerTrajet } from './trajet/lieux.js';
import { dessinerTransports } from './trajet/lignes-carte.js';
import { finSecours } from './secours.js';
finSecours();
// réseau très lent : au bout de 8 s, on le dit et on propose de réessayer (le chargement continue)
const demarrageLent = setTimeout(() => {
  const l = $('#loading');
  if (!l) return;
  l.firstElementChild.append(
    Object.assign(document.createElement('p'), { textContent: "C'est plus long que prévu : le réseau est lent." }),
    Object.assign(document.createElement('button'), {
      className: 'btn',
      textContent: 'Réessayer',
      onclick: () => location.reload()
    })
  );
}, 8000);
/** code : erreur dans le code, et non réseau. @type {(code?: unknown) => void} */
function echecDemarrage(code) {
  clearTimeout(demarrageLent);
  const l = $('#loading');
  if (!l) return;
  l.innerHTML = html`<div class="tc pad20">
    <p>${code ? 'Un problème est survenu au démarrage.' : "La carte n'a pas pu se charger (réseau ?)."}</p>
    <button class="btn" id="bootRetry">Réessayer</button>
  </div>`;
  // pas de onclick="…" dans le HTML : la politique de sécurité (CSP, voir index.html) l'interdit
  $('#bootRetry').onclick = () => location.reload();
  // les autres écrans aussi : sinon leurs squelettes d'attente resteraient affichés sans fin
  for (const s of ['#tdTop', '#list'])
    afficherErreur($(s), "La carte n'a pas pu se charger", 'Vérifiez le réseau, puis réessayez.', () =>
      location.reload()
    );
}
// Démarrage de l'appli, une fois data.json lu : état rempli, puis chaque écran dessiné
/** D : contenu de data.json. @type {(D: any) => void} */
export function demarrer(D) {
  clearTimeout(demarrageLent);
  remplirEtat(D);
  $('#loading').remove();
  // carte cachée avant d'être dessinée : le navigateur n'a pas à placer des milliers de tracés que l'on ne voit pas
  if (ouvreSurAujourdhui()) for (const v of ['#vMap', '#vToday']) $(v).classList.toggle('on', v === '#vToday');
  dessiner();
  dessinerTransports();
  decorerCarte();
  afficherCalques();
  afficherListe();
  afficherSejour();
  preparerTrajet();
  preparerReste();
  preparerAffaires();
  preparerVoix();
  centrerSur(720, 790, carteSvg.clientWidth < 700 ? 2.3 : 1.3);
  preparerAujourdhui();
  ouvrirRaccourci();
  dessinerFond(); // une fois l'écran choisi : si la carte est cachée, ses images attendent
  reprendreGuidage();
}
/* ================= Démarrage des extras ================= */
function preparerReste() {
  if (GPS_DISPONIBLE) {
    $('#bGps').hidden = false;
    $('#trkMap').hidden = false;
  }

  reprendreEnregistrement();
  // le relief (300 Ko) après le réseau des pistes : les trajets sont prêts plus tôt
  reseauOuNul()
    .then(altitudes)
    .catch(() => {})
    .then(chargerLeReste);
  afficherMeteo();
  if (EN_LIGNE_HTTPS && navigator.onLine && (!METEO || Date.now() - METEO.t > 3600e3)) telechargerMeteo();
  telechargerOuvertures();
  telechargerAvalanche();
  window.addEventListener('online', () => {
    if (!METEO || Date.now() - METEO.t > 3600e3) telechargerMeteo();
    telechargerOuvertures();
    telechargerAvalanche();
  });
  // appli gardée ouverte (guidage, écran allumé) : la météo, donc l'alerte vent, est rafraîchie toutes les heures
  setInterval(() => {
    const vue = document.visibilityState === 'visible';
    if (vue && EN_LIGNE_HTTPS && navigator.onLine && (!METEO || Date.now() - METEO.t > 3600e3)) telechargerMeteo();
  }, 600e3);
  lireRendezVousRecu();
  lirePointPartage();
  lireJourneeRecue();
  enregistrerServiceWorker(); // mise à jour de l'appli : js/appli/mise-a-jour.js
}

/* ================= Démarrage ================= */
// Lancé en dernier : tous les modules sont chargés.
// Rien ne s'enregistre (cookies bloqués, mémoire pleine) : le dire une fois, après le message de l'action en cours
let refusAnnonce = false;
surRefus(() => {
  if (refusAnnonce) return;
  refusAnnonce = true;
  setTimeout(
    () =>
      avertir('Rien ne s’enregistre : mémoire pleine ou cookies bloqués. Vos choix seront perdus à la fermeture', true),
    400
  );
});
// data.json et le stockage (IndexedDB : traces GPS, météo) sont lus en même temps
Promise.all([lectureDonnees, ouvrirStockage()])
  .then(([D, stockageLu]) => {
    chargerMeteo();
    try {
      demarrer(D);
      if (!stockageLu) avertir('Journées GPS illisibles pour le moment : fermez puis rouvrez l’appli', true);
    } catch (e) {
      console.error(e);
      const lieu = String(e?.stack || '').split('\n');
      noterErreur(String(e?.message || e), lieu.slice(0, 2).join(' '), true, 'démarrage');
      echecDemarrage(true);
    }
  })
  .catch(e => {
    noterErreur('data.json illisible : ' + (e?.message || e), 'demarrage.js', true, 'démarrage');
    echecDemarrage(false);
  });
