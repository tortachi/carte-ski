// @ts-check
/*
 * D'après une trace GPS : pistes descendues d'un bout à l'autre, avec leur durée, et temps d'attente au pied des
 * remontées. Pur calcul, testé dans tests/confort.test.mjs.
 */
import { remonteesPrises, traversees } from './bilan-journee.js';
/** @typedef {import('./bilan-journee.js').Ligne} Ligne */
/** @typedef {import('./rythme.js').PointTrace} PointTrace */
const PRES = 8, // 80 m autour de la gare du bas
  TROU = 120, // secondes sans point : on ne sait pas
  LENT = 0.5,
  RAPIDE = 32; // m/s
/** Durée (secondes) de chaque passage sur une piste, tracée du haut vers le bas. @type {(points: PointTrace[], piste: Ligne) => number[]} */
export const passagesPiste = (points, piste) =>
  traversees(points, piste, LENT, RAPIDE).map(m => points[m.j][0] - points[m.i][0]);
/** Attente au pied de chaque remontée prise. h : heure (0 à 23). @type {(points: PointTrace[], lignes: Ligne[]) => { n: string, s: number, h: number }[]} */
export function attentes(points, lignes) {
  return remonteesPrises(points, lignes).map(m => {
    const [x0, y0] = lignes.find(l => l.n === m.n)?.s ?? [0, 0];
    let k = m.i;
    while (
      k > 0 &&
      points[k][0] - points[k - 1][0] <= TROU &&
      Math.hypot(points[k - 1][1] - x0, points[k - 1][2] - y0) <= PRES
    )
      k--;
    return { n: m.n, s: points[m.i][0] - points[k][0], h: Math.floor(points[m.i][0] / 3600) };
  });
}
