/* ================= Dessin 2D ================= */
import { LI, PI } from '../etat.js';
export const pathOf = segs =>
  segs
    .map(s => {
      let d = 'M' + s[0] + ' ' + s[1];
      for (let i = 2; i < s.length; i += 2) d += 'L' + s[i] + ' ' + s[i + 1];
      return d;
    })
    .join('');
const segLen = s => {
  let L = 0;
  for (let i = 2; i < s.length; i += 2) L += Math.hypot(s[i] - s[i - 2], s[i + 1] - s[i - 1]);
  return L;
};
export const midOf = segs => {
  const s = segs.reduce((a, b) => (segLen(b) > segLen(a) ? b : a));
  let h = segLen(s) / 2;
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
export const mainSeg = p => p.s.reduce((a, b) => (segLen(b) > segLen(a) ? b : a));
export const centerOf = it => (it.k === 'p' ? midOf(it.s) : it.k === 'l' ? midOf([it.s]) : [it.x, it.y]);
export const ORDER = { b: 1, v: 2, r: 3, n: 4, f: 5 };
/* ================= SOS ================= */
export function nearestPiste(x, y) {
  let b = null,
    bd = 1e9;
  PI.forEach(p =>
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
export function nearestLift(x, y) {
  let b = null,
    bd = 1e9;
  LI.forEach(l => {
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
