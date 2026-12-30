// @ts-check
/*
 * Calque « Navettes et train violet » de la carte : les liaisons tracées le long des routes et les arrêts
 * (navettes.js). Touchez une liaison ou un arrêt pour sa fiche. Dessiné une fois le réseau chargé ; le calque les
 * masque ou les montre (classe hide-bus, js/carte/calques.js).
 */
import { FIN_NAVETTES } from '../base/constantes.js';
import { SAISON } from '../base/saison.js';
import { ecouter } from '../base/evenements.js';
import { $, heureTexte, html } from '../base/outils.js';
import { montrerPanneau } from '../carte/panneau.js';
import { reseauOuNul } from './calcul.js';
import { TRAIN_VIOLET } from '../logique/itineraire.js';
import { arretsNavettes, horairesNuit, lignesNavettes, libelleArret, minutesSoir } from './navettes.js';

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

// Départs de u vers v : les prochains et le dernier. Le réseau garde le train violet à part (type 6) des navettes
// (type 4) : js/logique/reseau.js. Avant 19 h, les navettes n'ont pas d'horaire dans l'appli : seulement le dernier.
/** @type {(u: number, v: number) => { train: boolean, texte: string } | null} */
function departs(u, v) {
  const m = minutesSoir();
  for (let j = G.off[u]; j < G.off[u + 1]; j++) {
    if (G.to[j] !== v || (G.ty[j] !== 4 && G.ty[j] !== 6)) continue;
    const train = G.ty[j] === 6,
      n = train ? null : horairesNuit(G, m)?.get(j),
      liste = train ? TRAIN_VIOLET[G.rf[j]] : (n?.departs ?? []),
      suivants = liste.filter(x => x >= m),
      dernier = liste[liste.length - 1];
    if (!liste.length) return { train, texte: m > FIN_NAVETTES ? 'horaires du soir à voir à l’arrêt' : '' };
    if (!suivants.length)
      return { train, texte: n?.incomplet ? 'départs suivants à voir à l’arrêt' : 'plus de départ' };
    const fin = n?.incomplet ? '' : `dernier ${heureTexte(dernier)}`;
    if (!train && m <= Math.max(FIN_NAVETTES, n?.continu ?? 0))
      return {
        train,
        texte: m > FIN_NAVETTES ? `passages continus jusqu’à ${heureTexte(n?.continu ?? 0)} · ${fin}` : fin
      };
    const heures = suivants.slice(0, 3).map(heureTexte).join(', ');
    return { train, texte: suivants.length > 3 && fin ? `${heures} · ${fin}` : heures };
  }
  return null;
}
/** @type {(u: number, v: number) => any} */
const ligneDeparts = (u, v) => {
  const d = departs(u, v);
  return d
    ? html`<li>
        ${d.train ? 'Train violet' : 'Navette'} vers
        <b>${libelleArret(G, v) || 'arrêt voisin'}</b>${d.texte ? ' : ' + d.texte : ''}
      </li>`
    : '';
};
const NOTE_DEPARTS = html`<p class="small">
  Gratuit. Heures prévues par les stations, à vérifier à l’arrêt : la neige peut les retarder.
</p>`;

/** @type {(id: string) => any} */
const ficheLiaison = id => {
  const [u, v] = id.slice(3).split('-').map(Number),
    train = departs(u, v)?.train;
  return html`<h3>${train ? 'Train violet' : 'Navette gratuite'}</h3>
    <p>${libelleArret(G, u) || 'Arrêt'} ↔ ${libelleArret(G, v) || 'Arrêt'}</p>
    <ul>
      ${ligneDeparts(u, v)}${ligneDeparts(v, u)}
    </ul>
    ${
      train
        ? html`<p class="small">
            Toute la journée, de Tignes 1800 : ${SAISON.trainViolet.versVal.join(', ')}.<br />De Val d'Isère :
            ${SAISON.trainViolet.versTignes.join(', ')}.
          </p>`
        : ''
    }
    ${NOTE_DEPARTS}`;
};

/** @type {(id: string) => any} */
const ficheArret = id => {
  const n = Number(id.slice(4)),
    liens = lignesNavettes(G).filter(l => l.u === n || l.v === n);
  return html`<h3>${libelleArret(G, n) || 'Arrêt'}</h3>
    <ul>
      ${liens.map(l => ligneDeparts(n, l.u === n ? l.v : l.u))}
    </ul>
    ${NOTE_DEPARTS}`;
};

// tracé en points (x y x y …) vers un chemin SVG
/** @type {(pts: number[]) => string} */
function cheminTransport(pts) {
  let d = '';
  for (let i = 0; i < pts.length; i += 2) d += (i ? 'L' : 'M') + pts[i].toFixed(1) + ' ' + pts[i + 1].toFixed(1);
  return d;
}
