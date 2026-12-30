// @ts-check
/*
 * Rythme réel du skieur d'après ses traces GPS : temps passé sur les pistes, comparé aux vitesses moyennes du calcul de
 * trajet. Les points restent dans le téléphone. Pur calcul, testé dans tests/logique.test.mjs.
 */
import { VITESSES } from './itineraire.js';
/** @typedef {import('./itineraire.js').Piste & { s: number[][] }} PisteTracee */
/** Point d'une trace : secondes depuis minuit, x, y (unités de 10 m), précision. @typedef {number[]} PointTrace */

// Les bornes du choix à la main : un rythme trop rapide ferait partir trop tard
export const RYTHME_MIN = 0.5,
  RYTHME_MAX = 1.4;
// en dessous, trop peu de ski pour en tirer un rythme (mètres)
export const DESCENTE_MIN = 5000;
export const CASE = 3; // 30 m : à cette distance d'une piste, on est dessus
const TROU = 60, // secondes sans point : on ne sait pas ce qui s'est passé
  VITESSE_MAX = 30, // m/s : au-delà, une erreur du GPS
  PAUSE_MAX = 120; // un arrêt plus long (repas, photo, attente) ne compte pas dans le rythme ; un court, si

/**
 * Pistes rangées par cases de 30 m, voisines comprises.
 * @param {PisteTracee[]} pistes
 * @returns {Map<string, number>} case → indice de piste
 */
export function casesDesPistes(pistes) {
  /** @type {Map<string, number>} */
  const cases = new Map();
  /** @type {[number, number, number][]} */
  const voisines = [];
  pistes.forEach((p, k) =>
    p.s.forEach(s => {
      for (let i = 2; i < s.length; i += 2) {
        const n = Math.max(1, Math.ceil(Math.hypot(s[i] - s[i - 2], s[i + 1] - s[i - 1]) / CASE));
        for (let m = 0; m <= n; m++) {
          const x = Math.floor((s[i - 2] + ((s[i] - s[i - 2]) * m) / n) / CASE),
            y = Math.floor((s[i - 1] + ((s[i + 1] - s[i - 1]) * m) / n) / CASE);
          cases.set(x + ',' + y, k);
          voisines.push([x, y, k]);
        }
      }
    })
  );
  for (const [x, y, k] of voisines)
    for (let dx = -1; dx <= 1; dx++)
      for (let dy = -1; dy <= 1; dy++) {
        const c = x + dx + ',' + (y + dy);
        if (!cases.has(c)) cases.set(c, k);
      }
  return cases;
}
/**
 * Descentes d'une trace : mètres parcourus sur les pistes, temps passé, et temps prévu au rythme moyen.
 * @param {PointTrace[]} points
 * @param {PisteTracee[]} pistes
 * @param {Map<string, number>} cases casesDesPistes(pistes)
 * @param {(x: number, y: number) => number} altitude
 */
export function mesurerDescentes(points, pistes, cases, altitude) {
  const bilan = { metres: 0, reel: 0, prevu: 0 };
  let pause = 0,
    enDescente = false;
  const piste = (/** @type {number[]} */ p) => cases.get(Math.floor(p[1] / CASE) + ',' + Math.floor(p[2] / CASE));
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1],
      b = points[i],
      dt = b[0] - a[0],
      d = Math.hypot(b[1] - a[1], b[2] - a[2]) * 10,
      k = piste(b);
    if (dt <= 0 || dt > TROU || d / dt > VITESSE_MAX || k === undefined || piste(a) === undefined) {
      [enDescente, pause] = [false, 0];
      continue;
    }
    if (d / dt < 0.7) {
      pause += dt;
      continue;
    }
    // une remontée longe souvent une piste : seules les descentes comptent
    if (altitude(b[1], b[2]) >= altitude(a[1], a[2])) {
      if (d > 20) enDescente = false;
      pause = 0;
      continue;
    }
    bilan.metres += d;
    bilan.reel += dt + (enDescente && pause <= PAUSE_MAX ? pause : 0);
    bilan.prevu += d / (VITESSES[pistes[k].c] / 3.6);
    [enDescente, pause] = [true, 0];
  }
  return bilan;
}
/** Rythme (1 : moyen), arrondi à 0,05 ; null : pas assez de ski enregistré. @type {(b: { metres: number, reel: number, prevu: number }) => number | null} */
export const rythmeMesure = b =>
  b.metres < DESCENTE_MIN || !b.reel
    ? null
    : Math.round(Math.min(RYTHME_MAX, Math.max(RYTHME_MIN, b.prevu / b.reel)) * 20) / 20;
