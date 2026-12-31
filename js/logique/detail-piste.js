// @ts-check
/*
 * Ce que le profil d'une piste dit de plus : longs plats (gênants en snowboard) et durée à son rythme.
 * Pur calcul, testé dans tests/confort.test.mjs.
 */
import { VITESSES } from './itineraire.js';
const PLAT = 0.05, // pente sous laquelle on perd sa vitesse
  LONG = 200; // mètres
/** Longueur du plus long plat, en mètres (0 : aucun assez long). pr : altitudes à pas régulier ; L : longueur. @type {(pr: number[] | undefined, L: number) => number} */
export function plusLongPlat(pr, L) {
  if (!pr || pr.length < 3 || !(L > 0)) return 0;
  const pas = L / (pr.length - 1);
  let max = 0,
    ici = 0;
  for (let i = 1; i < pr.length; i++) {
    ici = (pr[i - 1] - pr[i]) / pas < PLAT ? ici + pas : 0;
    max = Math.max(max, ici);
  }
  return max >= LONG ? Math.round(max / 10) * 10 : 0;
}
/** Secondes pour la descendre, comme dans le calcul de trajet. @type {(p: import('./itineraire.js').Piste, rythme: number) => number} */
export const dureePiste = (p, rythme) => p.L / ((VITESSES[p.c] * rythme) / 3.6);
