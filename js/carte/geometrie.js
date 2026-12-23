/* ================= Dessin 2D ================= */
import { PISTES, REMONTEES } from '../etat.js';
export const cheminSvg = segs =>
  segs
    .map(s => {
      let d = 'M' + s[0] + ' ' + s[1];
      for (let i = 2; i < s.length; i += 2) d += 'L' + s[i] + ' ' + s[i + 1];
      return d;
    })
    .join('');
const longueurSegment = s => {
  let L = 0;
  for (let i = 2; i < s.length; i += 2) L += Math.hypot(s[i] - s[i - 2], s[i + 1] - s[i - 1]);
  return L;
};
export const milieuDe = segs => {
  const s = segs.reduce((a, b) => (longueurSegment(b) > longueurSegment(a) ? b : a));
  let h = longueurSegment(s) / 2;
  for (let i = 2; i < s.length; i += 2) {
    const l = Math.hypot(s[i] - s[i - 2], s[i + 1] - s[i - 1]);
    if (h <= l) {
      const t = h / l;
      return [s[i - 2] + (s[i] - s[i - 2]) * t, s[i - 1] + (s[i + 1] - s[i - 1]) * t];
    }
    h -= l;
  }
  return [s[0], s[1]];
};
export const segmentPrincipal = p => p.s.reduce((a, b) => (longueurSegment(b) > longueurSegment(a) ? b : a));
export const centreDe = it =>
  it.k === 'p' || it.k === 'c' ? milieuDe(it.s) : it.k === 'l' ? milieuDe([it.s]) : [it.x, it.y];
export const ORDRE_COULEURS = { b: 1, v: 2, r: 3, n: 4, f: 5, h: 6 };
/* ================= SOS ================= */
export function pisteLaPlusProche(x, y) {
  let b = null,
    bd = 1e9;
  PISTES.forEach(p =>
    p.s.forEach(s => {
      for (let i = 0; i < s.length; i += 2) {
        const d = Math.hypot(s[i] - x, s[i + 1] - y);
        if (d < bd) {
          bd = d;
          b = p;
        }
      }
    })
  );
  return { p: b, d: bd * 10 };
}
export function remonteeLaPlusProche(x, y) {
  let b = null,
    bd = 1e9;
  REMONTEES.forEach(l => {
    if (l.t === 'Tapis' || l.hide) return;
    for (let i = 0; i < l.s.length; i += 2) {
      const d = Math.hypot(l.s[i] - x, l.s[i + 1] - y);
      if (d < bd) {
        bd = d;
        b = l;
      }
    }
  });
  return { l: b, d: bd * 10 };
}
