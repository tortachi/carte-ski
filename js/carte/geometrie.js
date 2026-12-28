// @ts-check
/* ================= Dessin 2D ================= */
import { PISTES, REMONTEES } from '../etat.js';
/** @typedef {import('../etat.js').Element} Element */
/** Attribut « d » d'un tracé, à partir de ses tronçons [x0, y0, x1, y1…]. @type {(segs: number[][]) => string} */
export const cheminSvg = segs =>
  segs
    .map(s => {
      let d = 'M' + s[0] + ' ' + s[1];
      for (let i = 2; i < s.length; i += 2) d += 'L' + s[i] + ' ' + s[i + 1];
      return d;
    })
    .join('');
/** @type {(s: number[]) => number} */
const longueurSegment = s => {
  let L = 0;
  for (let i = 2; i < s.length; i += 2) L += Math.hypot(s[i] - s[i - 2], s[i + 1] - s[i - 1]);
  return L;
};
/** Milieu du plus long tronçon. @type {(segs: number[][]) => [x: number, y: number]} */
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
/** @type {(p: Element) => number[]} */
export const segmentPrincipal = p =>
  p.s.reduce((/** @type {number[]} */ a, /** @type {number[]} */ b) =>
    longueurSegment(b) > longueurSegment(a) ? b : a
  );
/** @type {(it: Element) => [x: number, y: number]} */
export const centreDe = it =>
  it.k === 'p' || it.k === 'c' ? milieuDe(it.s) : it.k === 'l' ? milieuDe([it.s]) : [it.x, it.y];
/** @type {Record<string, number>} */
export const ORDRE_COULEURS = { b: 1, v: 2, r: 3, n: 4, f: 5, h: 6 };
/* ================= SOS ================= */
/** d en mètres. @type {(x: number, y: number) => { p: (typeof PISTES)[number] | null, d: number }} */
export function pisteLaPlusProche(x, y) {
  /** @type {(typeof PISTES)[number] | null} */
  let b = null;
  let bd = 1e9;
  PISTES.forEach(p =>
    p.s.forEach((/** @type {number[]} */ s) => {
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
/** d en mètres. @type {(x: number, y: number) => { l: (typeof REMONTEES)[number] | null, d: number }} */
export function remonteeLaPlusProche(x, y) {
  /** @type {(typeof REMONTEES)[number] | null} */
  let b = null;
  let bd = 1e9;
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
