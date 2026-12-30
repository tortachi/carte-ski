// @ts-check
/*
 * Partie « Itinéraire » d'Aujourd'hui : l'ouvrir et la montrer ; fermer le bandeau du trajet sur la carte.
 */
import { ecouter } from '../base/evenements.js';
import { $, carteSvg, faireDefilerVers } from '../base/outils.js';
import { desencombrer } from '../carte/dessin.js';
import { VUE_3D } from '../etat.js';
import { calculerTrajet } from '../trajet/resultat.js';
import { changerTRAJET, changerVUE_TRAJET } from '../trajet/trace.js';
export function ouvrirItineraire() {
  const d = $('#tdItin');
  d.open = true;
  if (d.closest('.view')?.classList.contains('on')) requestAnimationFrame(() => faireDefilerVers(d));
}
// « calculer le trajet » demandé depuis la carte ou l'alerte de retour : ouvrir la partie Itinéraire et calculer
ecouter('calculer-trajet', opt => {
  ouvrirItineraire();
  calculerTrajet(opt);
});
// Fermeture du bandeau (posée une fois par initialiserItineraire(), appelée par js/main.js)
export function initialiserItineraire() {
  $('#bannerX').onclick = () => {
    carteSvg.classList.remove('hl');
    $('#banner').classList.remove('on');
    $('#rSteps').classList.remove('on');
    $('#gRoute').innerHTML = '';
    changerTRAJET(null);
    changerVUE_TRAJET(null);
    desencombrer();
    if (VUE_3D) VUE_3D.paint();
  };
}
