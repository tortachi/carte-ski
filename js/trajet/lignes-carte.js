// @ts-check
/*
 * Calque « Navettes et train violet » de la carte : les liaisons tracées le long des routes et les arrêts
 * (navettes.js). Touchez une liaison ou un arrêt pour sa fiche. Dessiné une fois le réseau chargé ; le calque les
 * masque ou les montre (classe hide-bus, js/carte/calques.js).
 */
import { SAISON } from '../base/saison.js';
import { ecouter } from '../base/evenements.js';
import { $, html } from '../base/outils.js';
import { montrerPanneau } from '../carte/panneau.js';
import { reseauOuNul } from './calcul.js';
import { arretsNavettes, lignesNavettes, libelleArret } from './navettes.js';

const RAYON_ARRET = 9;
/** @type {import('../logique/reseau.js').Reseau | null} */
let G = null;

// Appelé au démarrage, une fois data.json lu (le réseau se construit à partir des pistes et remontées)
export function dessinerTransports() {
  reseauOuNul().then(reseau => {
    if (!reseau) return;
    G = reseau;
    const lignes = lignesNavettes(G).map(({ pts, u, v }) => {
      const d = cheminTransport(pts);
      return html`<g class="transport" data-id="${'tr:' + u + '-' + v}"
        ><path class="tr-case" d="${d}" /><path class="tr-lig" d="${d}" /><path class="tr-hit" d="${d}"
      /></g>`;
    });
    const arrets = arretsNavettes(G).map(
      a => html`<g class="arret" data-id="${'arr:' + a.n}"><circle cx="${a.x}" cy="${a.y}" r="${RAYON_ARRET}" /></g>`
    );
    $('#gLab').insertAdjacentHTML('beforebegin', html`<g class="transports">${lignes}${arrets}</g>`);
  });
}

// Fiche d'une liaison ou d'un arrêt (événement « fiche » : ecrireFiche ignore ces identifiants)
ecouter('fiche', id => {
  if (!G || !/^(tr|arr):/.test(id)) return;
  $('#lay').classList.remove('on');
  $('#sheetBody').innerHTML = id.startsWith('tr:') ? ficheLiaison(id) : ficheArret(id);
  montrerPanneau(id);
});

/** @type {(id: string) => any} */
const ficheLiaison = id => {
  const [u, v] = id.slice(3).split('-').map(Number);
  return html`<h3>Navette ou train violet</h3>
    <p>${libelleArret(G, u) || 'Arrêt'} ↔ ${libelleArret(G, v) || 'Arrêt'}</p>
    <p class="small">
      Navettes gratuites : dernier passage pris en compte à ${SAISON.navettes}. Horaires du train violet : voir Séjour.
    </p>`;
};

/** @type {(id: string) => any} */
const ficheArret = id => {
  const n = Number(id.slice(4)),
    liens = lignesNavettes(G).filter(l => l.u === n || l.v === n);
  return html`<h3>${libelleArret(G, n) || 'Arrêt'}</h3>
    <p class="small">Arrêt de navette gratuite. Lignes :</p>
    <ul>
      ${liens.map(l => html`<li>vers ${libelleArret(G, l.u === n ? l.v : l.u) || 'arrêt voisin'}</li>`)}
    </ul>`;
};

// tracé en points (x y x y …) vers un chemin SVG
/** @type {(pts: number[]) => string} */
function cheminTransport(pts) {
  let d = '';
  for (let i = 0; i < pts.length; i += 2) d += (i ? 'L' : 'M') + pts[i].toFixed(1) + ' ' + pts[i + 1].toFixed(1);
  return d;
}
