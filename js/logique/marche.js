// @ts-check
/*
 * Marche entre un point précis (position, pharmacie, restaurant…) et le réseau de trajets, qui ne connaît que les
 * pistes, les remontées et les navettes. Sans cela, une pharmacie à 300 m était « à 1 h 21 », et un sommet à 5 km des
 * pistes passait pour atteint.
 */
import { noeudProche, noeudsDepart, noeudsProches } from './reseau.js';
/** @typedef {import('./reseau.js').Reseau} Reseau */
/** @typedef {{ x: number, y: number }} Lieu */
/**
 * Nœuds de départ ou d'arrivée. marche : secondes à pied entre le point et chaque nœud (absent : on y est) ;
 * point : le lieu exact ; village : on y marche dans les rues.
 * @typedef {number[] & { marche?: Map<number, number>, point?: Lieu, village?: boolean }} Noeuds
 */
const RUES_MAX = 800, // mètres à vol d'oiseau, dans un village
  DENIVELE_MAX = 40,
  DETOUR = 1.3, // on ne marche pas tout droit
  VITESSE = 1.1, // m/s, dans la neige
  MONTEE = 6, // secondes de plus par mètre de dénivelé
  HORS_PISTE_MAX = 400, // au-delà, pas de chemin connu jusqu'au lieu
  DEPART_MAX = 1500; // un skieur égaré peut être plus loin : on l'aide quand même
const metres = (/** @type {Lieu} */ a, /** @type {Lieu} */ b) => Math.hypot(b.x - a.x, b.y - a.y) * 10;
/** @type {(G: Reseau, n: number) => Lieu} */
const pointDe = (G, n) => ({ x: G.X[2 * n], y: G.X[2 * n + 1] });
const altitude = (/** @type {Reseau} */ G, /** @type {Lieu} */ p) => G.Z[noeudProche(G, p.x, p.y)];
/** @type {(d: number, denivele: number) => number | null} */
const parLesRues = (d, denivele) =>
  d > RUES_MAX || Math.abs(denivele) > DENIVELE_MAX ? null : (d * DETOUR) / VITESSE + Math.abs(denivele) * MONTEE;
/** Secondes à pied entre deux points d'un village ; null : trop loin ou trop raide. @type {(G: Reseau, a: Lieu, b: Lieu) => number | null} */
export const marcheVillage = (G, a, b) => parLesRues(metres(a, b), altitude(G, b) - altitude(G, a));
// à deux minutes près, on préfère marcher que de changer de moyen
/** @type {(sec: number, autre: number) => boolean} */
export const mieuxAPied = (sec, autre) => sec <= autre + 120;
/** Arrêts de navette et de train, gardés en mémoire par réseau. @type {WeakMap<Reseau, number[]>} */
const arretsGardes = new WeakMap();
/** @type {(G: Reseau) => number[]} */
function arrets(G) {
  let l = arretsGardes.get(G);
  if (!l) {
    const s = new Set();
    G.ty.forEach((t, j) => (t === 4 || t === 6) && s.add(G.fr[j]).add(G.to[j]));
    arretsGardes.set(G, (l = [...s]));
  }
  return l;
}
/**
 * Nœuds d'où partir d'un point, ou par où y arriver, avec leur temps de marche ; vide : aucun chemin connu.
 * @param {Reseau} G
 * @param {Lieu} p
 * @param {{ depart?: boolean, village?: boolean }} [opt] village : lieu dans un village, à portée à pied de tout ce qui
 * l'entoure ; sinon les pistes voisines, et les arrêts de navette à pied
 * @returns {Noeuds}
 */
export function noeudsAPied(G, p, { depart = false, village = false } = {}) {
  /** @type {Map<number, number>} */
  const marche = new Map(),
    z = altitude(G, p),
    proches = depart ? noeudsDepart(G, p.x, p.y) : noeudsProches(G, p.x, p.y);
  for (const n of proches) {
    const d = metres(p, pointDe(G, n)),
      montee = depart ? G.Z[n] - z : z - G.Z[n];
    if (d <= (depart ? DEPART_MAX : HORS_PISTE_MAX))
      marche.set(n, (d * DETOUR) / VITESSE + Math.max(0, montee) * MONTEE);
  }
  const rues = village ? Array.from({ length: G.N }, (_, n) => n) : arrets(G);
  for (const n of rues) {
    if (G.off[n] === G.off[n + 1] && depart) continue; // cul-de-sac
    const t = parLesRues(metres(p, pointDe(G, n)), G.Z[n] - z);
    if (t !== null) marche.set(n, Math.min(t, marche.get(n) ?? Infinity));
  }
  return Object.assign([...marche.keys()], { marche, point: p, village });
}
// Départ et arrivée au même endroit : un nœud commun, à moins d'une minute et demie de marche en tout
/** @type {(src: Noeuds, dst: Noeuds) => boolean} */
export const memeEndroit = (src, dst) =>
  src.some(n => dst.includes(n) && (src.marche?.get(n) ?? 0) + (dst.marche?.get(n) ?? 0) < 90);
