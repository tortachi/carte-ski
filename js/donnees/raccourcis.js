// @ts-check
/*
 * Raccourcis de l'icône (appui long, sur Android) : « ?ecran=sos » ouvre directement cet écran.
 */
import { $, faireDefilerVers } from '../base/outils.js';
import { ouvrirItineraire } from '../ecrans/itineraire.js';
import { afficherEcran } from '../ecrans/navigation.js';
export function ouvrirRaccourci() {
  const e = new URLSearchParams(location.search).get('ecran');
  if (!e) return;
  history.replaceState(history.state, '', location.pathname); // un rechargement ne doit pas y revenir
  if (e === 'sos') afficherEcran('vSos');
  else if (e === 'chercher') afficherEcran('vList');
  else if (e === 'itineraire') {
    afficherEcran('vToday');
    ouvrirItineraire();
  } else if (e === 'pense-bete') {
    afficherEcran('vMe');
    $('#sPense > details').open = true;
    faireDefilerVers($('#sPense'));
  }
}
