// @ts-check
/*
 * Plan schématique, façon plan des pistes de la station : calculs sans affichage (testés dans Node).
 * Projection « cavalière » vue du nord : l'ouest à gauche, l'est à droite comme sur la carte, et plus un point
 * est haut ou loin vers le sud (les glaciers), plus il monte à l'écran. Les villages sont donc en bas, les
 * sommets en haut. Puis simplification et lissage des tracés, et choix des étiquettes qui ne se chevauchent pas.
 */

// réglages de la vue : inclinaison du regard (degrés au-dessus de l'horizon), exagération du relief,
// décalage vers la gauche des points situés plus au sud (pour que les vallées ne s'empilent pas)
export const VUE_SCHEMA = { inclinaison: 40, exageration: 1.6, decalage: -0.3 };
const T = (VUE_SCHEMA.inclinaison * Math.PI) / 180,
  PROFONDEUR = Math.sin(T),
  HAUTEUR = (Math.cos(T) * VUE_SCHEMA.exageration) / 10,
  Y_CENTRE = 800,
  Y_NORD = 260;
/**
 * Point de carte (x, y en unités de 10 m) à l'altitude z (m) → point du schéma [x, y], y vers le bas comme en SVG.
 * @param {number} x
 * @param {number} y
 * @param {number} z
 * @returns {[number, number]}
 */
export const projeterSchema = (x, y, z) => [
  x + VUE_SCHEMA.decalage * (y - Y_CENTRE),
  -((y - Y_NORD) * PROFONDEUR + z * HAUTEUR)
];

/**
 * Simplifie un tracé (Douglas-Peucker) : garde les points qui s'écartent de plus de eps de la ligne droite.
 * @param {[number, number][]} pts
 * @param {number} eps
 * @returns {[number, number][]}
 */
export function simplifier(pts, eps) {
  if (pts.length < 3) return pts;
  const [a, b] = [pts[0], pts[pts.length - 1]],
    dx = b[0] - a[0],
    dy = b[1] - a[1],
    l = Math.hypot(dx, dy);
  let dmax = -1,
    k = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const p = pts[i],
      d = l ? Math.abs(dy * p[0] - dx * p[1] + b[0] * a[1] - b[1] * a[0]) / l : Math.hypot(p[0] - a[0], p[1] - a[1]);
    if (d > dmax) [dmax, k] = [d, i];
  }
  if (dmax <= eps) return [a, b];
  return [...simplifier(pts.slice(0, k + 1), eps).slice(0, -1), ...simplifier(pts.slice(k), eps)];
}

const f1 = (/** @type {number} */ v) => +v.toFixed(1);
/**
 * Chemin SVG lissé passant par chaque point (courbe de Catmull-Rom écrite en courbes de Bézier).
 * @param {[number, number][]} p
 * @returns {string}
 */
export function cheminLisse(p) {
  if (p.length < 3) return p.map((q, i) => `${i ? 'L' : 'M'}${f1(q[0])} ${f1(q[1])}`).join('');
  let s = `M${f1(p[0][0])} ${f1(p[0][1])}`;
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[i - 1] || p[i],
      b = p[i],
      c = p[i + 1],
      d = p[i + 2] || c;
    s += `C${f1(b[0] + (c[0] - a[0]) / 6)} ${f1(b[1] + (c[1] - a[1]) / 6)} ${f1(c[0] - (d[0] - b[0]) / 6)} ${f1(
      c[1] - (d[1] - b[1]) / 6
    )} ${f1(c[0])} ${f1(c[1])}`;
  }
  return s;
}

/**
 * Étiquette candidate : centre (x, y) en unités du schéma, taille l × h en pixels d'écran, priorité (la plus
 * forte est placée d'abord).
 * @typedef {{ x: number, y: number, l: number, h: number, pr: number }} Etiquette
 */
/**
 * Étiquettes à afficher quand une unité du schéma fait k pixels : par priorité décroissante, chacune est gardée
 * si sa boîte (plus une marge) ne touche aucune boîte déjà gardée. Renvoie un tableau de booléens.
 * @param {Etiquette[]} et
 * @param {number} k
 * @param {number} [marge] pixels
 * @returns {boolean[]}
 */
export function etiquettesVisibles(et, k, marge = 3) {
  const ordre = et.map((_, i) => i).sort((a, b) => et[b].pr - et[a].pr),
    vu = et.map(() => false),
    cases = new Map(),
    C = 60,
    cle = (/** @type {number} */ i, /** @type {number} */ j) => i * 100003 + j;
  for (const i of ordre) {
    const e = et[i],
      x0 = e.x * k - e.l / 2 - marge,
      x1 = e.x * k + e.l / 2 + marge,
      y0 = e.y * k - e.h / 2 - marge,
      y1 = e.y * k + e.h / 2 + marge;
    let libre = true;
    const ci0 = Math.floor(x0 / C),
      ci1 = Math.floor(x1 / C),
      cj0 = Math.floor(y0 / C),
      cj1 = Math.floor(y1 / C);
    for (let ci = ci0; ci <= ci1 && libre; ci++)
      for (let cj = cj0; cj <= cj1 && libre; cj++)
        for (const b of cases.get(cle(ci, cj)) || [])
          if (x0 < b[2] && b[0] < x1 && y0 < b[3] && b[1] < y1) libre = false;
    if (!libre) continue;
    vu[i] = true;
    for (let ci = ci0; ci <= ci1; ci++)
      for (let cj = cj0; cj <= cj1; cj++) {
        const k2 = cle(ci, cj);
        if (!cases.has(k2)) cases.set(k2, []);
        cases.get(k2).push([x0, y0, x1, y1]);
      }
  }
  return vu;
}
