// @ts-check
/*
 * Temps écoulé depuis la dernière vraie pause (10 minutes au même endroit), d'après la trace. Un trou dans la trace
 * de plus de 10 minutes compte comme une pause. Pur calcul, testé dans tests/confort.test.mjs.
 */
const PAUSE = 600, // secondes
  RAYON = 8; // 80 m : le restaurant et sa terrasse
/** Secondes depuis la fin de la dernière pause, ou depuis le départ. @type {(points: import('./rythme.js').PointTrace[]) => number} */
export function sansPause(points) {
  if (points.length < 2) return 0;
  let depuis = points[0][0],
    ancre = 0;
  for (let i = 1; i < points.length; i++) {
    const [t, x, y] = points[i],
      a = points[ancre];
    if (t - points[i - 1][0] >= PAUSE) depuis = t;
    if (Math.hypot(x - a[1], y - a[2]) > RAYON || t - points[i - 1][0] >= PAUSE) ancre = i;
    else if (t - a[0] >= PAUSE) depuis = t;
  }
  return points[points.length - 1][0] - depuis;
}
