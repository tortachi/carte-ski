// @ts-check
/*
 * « Plus de descente » : le calcul du plus court n'ajoute jamais de boucle. Ici, on essaie de passer par le haut de chaque
 * remontée voisine, et on garde le trajet qui descend le plus sans dépasser le temps permis ni repasser au même endroit.
 * Pur calcul, testé dans tests/logique.test.mjs.
 */
/** @typedef {import('./reseau.js').Reseau} Reseau */
/** @typedef {import('./itineraire.js').Trajet} Trajet */
/** @typedef {import('./marche.js').Noeuds} Noeuds */

/** Dénivelé descendu à skis (m). @type {(G: Reseau, path: number[]) => number} */
export const descenteSkis = (G, path) =>
  path.reduce((s, j) => s + (G.ty[j] === 0 ? Math.max(0, G.Z[G.fr[j]] - G.Z[G.to[j]]) : 0), 0);
/** Deux trajets à la suite, par le nœud n ; null s'ils passent deux fois au même endroit. @type {(G: Reseau, A: Trajet, B: Trajet, n: number) => Trajet | null} */
function joindre(G, A, B, n) {
  const vus = new Set(A.path.map(j => G.fr[j]));
  if (!B.path.length || B.path.some(j => vus.has(G.to[j]))) return null;
  const dist = Float64Array.from(A.dist);
  dist[n] = A.t;
  for (const j of B.path) dist[G.to[j]] = A.t + B.dist[G.to[j]];
  return {
    ...B,
    t: A.t + B.t,
    path: [...A.path, ...B.path],
    dep: A.dep,
    dist,
    marche: { avant: A.marche?.avant ?? null, apres: B.marche?.apres ?? null }
  };
}
/**
 * @param {Reseau} G
 * @param {Trajet} R trajet de départ
 * @param {Noeuds} src
 * @param {Noeuds} dst
 * @param {Float64Array} durees durées depuis src vers chaque nœud (secondes)
 * @param {number} tempsMax durée à ne pas dépasser (secondes)
 * @param {(src: Noeuds, dst: Noeuds, dep: number) => Trajet | null} trajet
 * @returns {Trajet} R si rien de mieux
 */
export function detourParRemontee(G, R, src, dst, durees, tempsMax, trajet) {
  let mieux = R,
    descente = descenteSkis(G, R.path) + 100; // pour moins de 100 m de plus, autant aller au plus court
  const sommets = new Set(G.lift.filter(Boolean).map(l => l[1]));
  for (const n of sommets) {
    if (!(durees[n] < tempsMax)) continue;
    const A = trajet(src, [n], R.dep);
    if (!A || !A.path.length) continue;
    const B = trajet([n], dst, R.dep + A.t / 60);
    if (!B || A.t + B.t > tempsMax) continue;
    const total = joindre(G, A, B, n),
      d = total ? descenteSkis(G, total.path) : 0;
    if (total && d > descente) [mieux, descente] = [total, d];
  }
  return mieux;
}
