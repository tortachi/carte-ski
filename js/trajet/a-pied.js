// @ts-check
/*
 * Marche dans le village : le réseau de trajets ne connaît que les pistes, les remontées et les navettes. Sans cela,
 * une pharmacie à 300 m était « à 1 h 21 », et un hôtel à 200 m de l'arrêt n'avait plus de navette le soir.
 */
import { FIN_NAVETTES } from '../base/constantes.js';
import { $, distanceTexte, dureeTexte, html } from '../base/outils.js';
import { DERNIERE_POSITION, MA_POSITION, trouverElement } from '../etat.js';
import { noeudProche } from '../logique/reseau.js';
import { dijkstra } from './calcul.js';
import { minutesSoir, optionsSoir } from './horaires.js';
import { arretsNavettes } from './navettes.js';
/** @typedef {import('../logique/reseau.js').Reseau} Reseau */
/** @typedef {import('../logique/itineraire.js').Trajet} Trajet */
/** @typedef {{ x: number, y: number }} Lieu */
const DISTANCE_MAX = 800, // mètres, à vol d'oiseau
  DENIVELE_MAX = 40,
  DETOUR = 1.3, // les rues ne vont pas tout droit
  VITESSE = 1.1, // m/s, dans la neige
  // lieux de data.json relevés dans les villages seulement (docs/donnees.md)
  DANS_LES_VILLAGES = ['sante', 'loc', 'com', 'dab', 'stat', 'util'];
/** Secondes de marche entre deux points ; null : trop loin ou trop raide. @type {(G: Reseau, a: Lieu, b: Lieu) => number | null} */
function marche(G, a, b) {
  const d = Math.hypot(b.x - a.x, b.y - a.y) * 10;
  if (d > DISTANCE_MAX) return null;
  const denivele = Math.abs(G.Z[noeudProche(G, a.x, a.y)] - G.Z[noeudProche(G, b.x, b.y)]);
  return denivele > DENIVELE_MAX ? null : (d * DETOUR) / VITESSE + denivele * 6;
}
/** Marche jusqu'à un lieu du village ; null aussi s'il n'est pas dans un village. @type {(G: Reseau, de: Lieu, lieu: import('../etat.js').Element) => number | null} */
export const marcheVillage = (G, de, lieu) =>
  lieu.vil || DANS_LES_VILLAGES.includes(lieu.t) ? marche(G, de, /** @type {any} */ (lieu)) : null;
/** Arrêts de navette ou de train où l'on peut aller à pied, le plus proche d'abord. @type {(G: Reseau, p: Lieu) => { n: number, sec: number }[]} */
export const arretsAPied = (G, p) =>
  arretsNavettes(G)
    .flatMap(({ n }) => {
      const sec = marche(G, p, { x: G.X[2 * n], y: G.X[2 * n + 1] });
      // à moins d'une minute, on y est : un départ à l'heure pile n'est pas raté
      return sec === null ? [] : [{ n, sec: sec < 60 ? 0 : sec }];
    })
    .sort((a, b) => a.sec - b.sec);
/**
 * Trajet quand les remontées sont fermées : à pied jusqu'à l'arrêt, en navette ou en train, puis à pied jusqu'à
 * l'arrivée. La marche compte dans la durée (R.t), et R.marche la décrit pour les étapes et le tracé.
 * @param {Reseau} G
 * @param {number[]} src
 * @param {number[]} dst
 * @param {number} m départ, en minutes (js/trajet/horaires.js, minutesSoir)
 * @param {number} lvl
 * @param {import('./calcul.js').OptionsTrajet} opt optionsSoir
 * @param {{ de?: Lieu | null, a?: Lieu | null }} lieux points exacts, s'ils ne sont pas un village
 * @returns {Trajet | null}
 */
export function trajetFerme(G, src, dst, m, lvl, opt, { de, a }) {
  const A = de && arretsAPied(G, de)[0],
    B = a && arretsAPied(G, a)[0],
    avant = A ? A.sec : 0,
    apres = B ? B.sec : 0,
    // la nuit, on ne part ni n'arrive par une piste : seulement par l'arrêt
    direct = opt.sansPiste && (A || B) ? null : dijkstra(G, src, dst, m, lvl, opt),
    R = A || B ? dijkstra(G, A ? [A.n] : src, B ? [B.n] : dst, m + avant / 60, lvl, opt) : null,
    tout = de && a ? marche(G, de, a) : null,
    point = (/** @type {number} */ n) => [G.X[2 * n], G.X[2 * n + 1]];
  /** @type {Trajet[]} */
  const choix = direct ? [direct] : [];
  if (R)
    choix.push({
      ...R,
      dep: m,
      t: avant + R.t + apres,
      dist: R.dist.map(x => x + avant),
      marche: {
        avant: A && de ? { sec: avant, pts: [de.x, de.y, ...point(A.n)] } : null,
        apres: B && a ? { sec: apres, pts: [...point(B.n), a.x, a.y] } : null
      }
    });
  if (tout !== null && de && a)
    choix.push({
      t: tout,
      path: [],
      dep: m,
      dist: new Float64Array(G.N),
      marche: { avant: null, apres: { sec: tout, pts: [de.x, de.y, a.x, a.y] } }
    });
  return choix.sort((x, y) => x.t - y.t)[0] ?? null;
}
/** Retour en navette le soir (dès 19 h, ou maintenant s'il est plus tard) : s'il existe, l'heure limite des remontées ne
 * presse pas. null sinon. @type {(G: Reseau, de: Lieu, src: number[], dst: number[]) => Trajet | null} */
export function retourDeNuit(G, de, src, dst) {
  const m = Math.max(minutesSoir(), FIN_NAVETTES + 1);
  return trajetFerme(G, src, dst, m, 1, optionsSoir(G, true, m), { de });
}
const lieuDe = (/** @type {string} */ v) => {
  if (v === 'gps:') return MA_POSITION || DERNIERE_POSITION;
  const e = /^[om]:/.test(v) ? trouverElement(v.slice(2)) : null;
  return e && isFinite(e.x) ? /** @type {import('../etat.js').Element & Lieu} */ (e) : null;
};
/** Points exacts du départ et de l'arrivée choisis dans « Aller à… » ; null pour un village ou une remontée. */
export const lieuxChoisis = () => ({ de: lieuDe($('#rFrom').value), a: lieuDe($('#rTo').value) });
// « À pied dans le village : ≈ 6 min », pour les lieux choisis, si c'est plus court que duree (secondes) ; '' sinon
/** @type {(G: Reseau, src: number[], duree?: number) => any} */
export function aPiedHTML(G, src, duree = Infinity) {
  const { de, a } = lieuxChoisis(),
    depuis = de || { x: G.X[2 * src[0]], y: G.X[2 * src[0] + 1] },
    t = a && 'id' in a ? marcheVillage(G, depuis, a) : null;
  if (!a || !('id' in a) || t === null || t >= duree) return '';
  return html`<div class="alt">
    <span
      >À pied dans le village : <b>≈ ${dureeTexte(Math.max(60, t))}</b> ·
      ${distanceTexte(Math.hypot(a.x - depuis.x, a.y - depuis.y) * 10)} à vol d'oiseau</span
    ><button type="button" class="btn acc" data-act="show" data-id="${a.id}">Voir sur la carte</button>
  </div>`;
}
