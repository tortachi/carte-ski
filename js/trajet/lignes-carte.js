/*
 * Calque « Navettes et train violet » de la carte : les liaisons tracées le long des routes (navettes.js).
 * Dessinées une fois le réseau chargé, après le dessin de la carte ; le calque les masque ou les montre
 * (classe hide-bus, js/carte/calques.js).
 */
import { calqueCarte, html } from '../base/outils.js';
import { reseauOuNul } from './calcul.js';
import { lignesNavettes } from './navettes.js';

// Appelé au démarrage, une fois data.json lu (le réseau se construit à partir des pistes et remontées)
export function dessinerTransports() {
  reseauOuNul().then(G => {
    if (!G) return;
    const lignes = lignesNavettes(G).map(
      ({ pts, a, b }) =>
        html`<g class="transport"
          ><title>Navette ou train violet : ${a} – ${b}</title><path class="tr-case" d="${cheminTransport(pts)}" /><path
            class="tr-lig"
            d="${cheminTransport(pts)}"
        /></g>`
    );
    calqueCarte.insertAdjacentHTML('beforeend', html`<g class="transports">${lignes}</g>`);
  });
}

// tracé en points (x y x y …) vers un chemin SVG
function cheminTransport(pts) {
  let d = '';
  for (let i = 0; i < pts.length; i += 2) d += (i ? 'L' : 'M') + pts[i].toFixed(1) + ' ' + pts[i + 1].toFixed(1);
  return d;
}
