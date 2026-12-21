/*
 * Démarrage : lecture de data.json et du stockage, puis demarrer() remplit l'état et dessine chaque écran.
 * Lancé en dernier (js/main.js) : tous les modules sont chargés.
 */
import { enregistrerServiceWorker } from './appli/mise-a-jour.js';
import { annoncerNouveautes } from './appli/nouveautes.js';
import { preparerAujourdhui } from './aujourdhui/ecran.js';
import { lireRendezVousRecu } from './aujourdhui/rendez-vous.js';
import {
  $,
  afficherErreur,
  avertir,
  carteSvg,
  choisir,
  EN_LIGNE_HTTPS,
  estHeure,
  GPS_DISPONIBLE,
  html,
  objet,
  tableau
} from './base/outils.js';
import { lire, ouvrirStockage } from './base/stockage.js';
import { afficherCalques } from './carte/calques.js';
import { centrerSur } from './carte/deplacement.js';
import { dessiner } from './carte/dessin.js';
import { dessinerFond } from './carte/fonds.js';
import { altitudes } from './carte/relief.js';
import { preparerAffaires } from './ecrans/affaires.js';
import { afficherListe } from './ecrans/chercher.js';
import { afficherIdees } from './ecrans/idees.js';
import { afficherSejour } from './ecrans/reglages.js';
import { changerJOURNEE, JOURNEE, parId, remplirEtat } from './etat.js';
import { lirePointPartage } from './gps/partage.js';
import { reprendreEnregistrement } from './gps/suivi.js';
import { afficherMeteo, chargerMeteo, METEO, telechargerMeteo } from './meteo/meteo.js';
import { decorerCarte } from './ouvertures/carte-ouvertures.js';
import { telechargerOuvertures } from './ouvertures/recuperation.js';
import { preparerTrajet } from './trajet/lieux.js';
import { dessinerTransports } from './trajet/lignes-carte.js';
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
export function demarrer(D) {
  clearTimeout(demarrageLent);
  remplirEtat(D);
  $('#loading').remove();
  dessiner();
  dessinerTransports();
  decorerCarte();
  dessinerFond();
  afficherCalques();
  afficherIdees();
  afficherListe();
  afficherSejour();
  preparerTrajet();
  preparerReste();
  preparerAffaires();
  centrerSur(720, 790, carteSvg.clientWidth < 700 ? 2.3 : 1.3);
  preparerAujourdhui();
  annoncerNouveautes();
}
/* ================= Démarrage des extras ================= */
function preparerReste() {
  changerJOURNEE(
    Object.assign(
      { list: [], lunch: '', lt: '12:30', ld: 60, from: 'home:', dep: '09:00', snow: true },
      objet(lire('tvi3.day', {}))
    )
  );
  JOURNEE.list = tableau(JOURNEE.list)
    .filter(id => parId[id])
    .slice(0, 14);
  if (typeof JOURNEE.from !== 'string') JOURNEE.from = 'home:';
  if (typeof JOURNEE.lunch !== 'string') JOURNEE.lunch = '';
  if (!estHeure(JOURNEE.dep)) JOURNEE.dep = '09:00';
  if (!estHeure(JOURNEE.lt)) JOURNEE.lt = '12:30';
  JOURNEE.ld = choisir(+JOURNEE.ld, [45, 60, 90], 60);
  JOURNEE.snow = JOURNEE.snow !== false;
  if (GPS_DISPONIBLE) {
    $('#bGps').hidden = false;
    $('#trkMap').hidden = false;
  }

  reprendreEnregistrement();
  altitudes().catch(() => {});
  afficherMeteo();
  if (EN_LIGNE_HTTPS && navigator.onLine && (!METEO || Date.now() - METEO.t > 3600e3)) telechargerMeteo();
  telechargerOuvertures();
  window.addEventListener('online', () => {
    if (!METEO || Date.now() - METEO.t > 3600e3) telechargerMeteo();
    telechargerOuvertures();
  });
  // appli gardée ouverte (guidage, écran allumé) : la météo, donc l'alerte vent, est rafraîchie toutes les heures
  setInterval(() => {
    const vue = document.visibilityState === 'visible';
    if (vue && EN_LIGNE_HTTPS && navigator.onLine && (!METEO || Date.now() - METEO.t > 3600e3)) telechargerMeteo();
  }, 600e3);
  lireRendezVousRecu();
  lirePointPartage();
  enregistrerServiceWorker(); // mise à jour de l'appli : js/appli/mise-a-jour.js
}

/* ================= Démarrage ================= */
// Lancé en dernier : tous les modules sont chargés.
// data.json et le stockage (IndexedDB : traces GPS, météo) sont lus en même temps
const lireDonnees = fetch('data.json', { signal: AbortSignal.timeout(20e3) }).then(r => {
  if (!r.ok) throw 0;
  return r.json();
});
Promise.all([lireDonnees, ouvrirStockage()])
  .then(([D, stockageLu]) => {
    chargerMeteo();
    try {
      demarrer(D);
      if (!stockageLu) avertir('Journées GPS illisibles pour le moment : fermez puis rouvrez l’appli', true);
    } catch (e) {
      console.error(e);
      echecDemarrage(true);
    }
  })
  .catch(() => echecDemarrage(false));
