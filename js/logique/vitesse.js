// @ts-check
/*
 * Trace découpée en morceaux de même allure : 0 sous 20 km/h, 1 sous 40, 2 sous 60, 3 au-delà. Pur calcul, testé
 * dans tests/confort.test.mjs.
 */
const FENETRE = 8, // secondes : d'un point au suivant, le GPS tremble trop
  TROU = 120,
  MAX = 130; // km/h : au-delà, une erreur du GPS
/** @type {(points: import('./rythme.js').PointTrace[]) => { c: number, s: number[] }[]} */
export function morceauxVitesse(points) {
  /** @type {{ c: number, s: number[] }[]} */
  const out = [];
  let j = 0;
  for (let i = 1; i < points.length; i++) {
    const [t, x, y] = points[i],
      [t0, x0, y0] = points[i - 1];
    if (t - t0 > TROU || t <= t0) {
      j = i;
      continue;
    }
    while (j < i - 1 && t - points[j + 1][0] >= FENETRE) j++;
    const v = ((Math.hypot(x - points[j][1], y - points[j][2]) * 10) / (t - points[j][0])) * 3.6;
    if (v > MAX) continue;
    const c = Math.min(3, Math.floor(v / 20)),
      dernier = out[out.length - 1],
      suite = dernier && dernier.s[dernier.s.length - 2] === x0 && dernier.s[dernier.s.length - 1] === y0;
    if (suite && dernier.c === c) dernier.s.push(x, y);
    else out.push({ c, s: [x0, y0, x, y] });
  }
  return out;
}
