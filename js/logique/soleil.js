// @ts-check
/*
 * Soleil, sans affichage ni état global : position du soleil à une date et une heure, et zones à l'ombre du
 * relief. Sert à la vue 3D (lumière), à l'écran des conditions (hauteur du soleil) et à tools/soleil.mjs, qui
 * fabrique les calques d'ombre sun/oHHMM.png à partir de relief.png. Testé dans tests/logique.test.mjs.
 */
import { heureParis } from '../base/temps.js';

/**
 * Position du soleil à Val d'Isère : [azimut depuis le nord vers l'est, hauteur au-dessus de l'horizon], en degrés.
 * Formules courtes (précision ≈ 1°), suffisantes pour l'ombre d'une montagne.
 * @param {string} d jour « AAAA-MM-JJ »
 * @param {number} m minutes depuis minuit, heure de Paris
 * @returns {[number, number]}
 */
export function positionSoleil(d, m) {
  const R0 = Math.PI / 180,
    D = heureParis(d, m * 60) / 864e5 - 10957.5, // jours depuis le 1er janvier 2000 à midi
    g = (357.529 + 0.98560028 * D) * R0,
    L = (280.459 + 0.98564736 * D + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * R0,
    e = (23.439 - 0.00000036 * D) * R0,
    ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L)),
    dec = Math.asin(Math.sin(e) * Math.sin(L)),
    gmst = (((18.697374558 + 24.06570982441908 * D) % 24) + 24) % 24,
    H = (gmst * 15 + 6.95) * R0 - ra,
    la = 45.45 * R0;
  const el = Math.asin(Math.sin(la) * Math.sin(dec) + Math.cos(la) * Math.cos(dec) * Math.cos(H)),
    az = Math.atan2(-Math.sin(H), Math.tan(dec) * Math.cos(la) - Math.sin(la) * Math.cos(H));
  return [(((az / R0) % 360) + 360) % 360, el / R0];
}

// Heures des calques d'ombre : toutes les 30 minutes de 8:00 à 18:00 (en minutes depuis minuit)
export const HEURES_CALQUES = Array.from({ length: 21 }, (_, i) => 480 + 30 * i);

/**
 * Relief en grille : altitude (m) de chaque case, ligne par ligne du nord au sud, d'ouest en est.
 * @typedef {object} Relief
 * @property {Float64Array | number[]} alt
 * @property {number} largeur cases par ligne
 * @property {number} hauteur nombre de lignes
 * @property {number} pasX taille d'une case d'ouest en est, en mètres
 * @property {number} pasY taille d'une case du nord au sud, en mètres
 */

/**
 * Cases à l'ombre quand le soleil est à (azimut, hauteur) : 1 à l'ombre, 0 au soleil. Une case est à l'ombre
 * si sa pente est tournée à l'opposé du soleil (ou le reçoit presque à plat), ou si le relief, plus loin en
 * direction du soleil, passe au-dessus du rayon qui la rejoint.
 * @param {Relief} r
 * @param {number} azimut degrés depuis le nord vers l'est
 * @param {number} hauteur degrés au-dessus de l'horizon
 * @returns {Uint8Array}
 */
export function ombres({ alt, largeur: W, hauteur: N, pasX, pasY }, azimut, hauteur) {
  const a = (azimut * Math.PI) / 180,
    h = (hauteur * Math.PI) / 180;
  // vers le soleil : est = sin a, sud = -cos a ; en cases par mètre parcouru à l'horizontale
  const vx = Math.sin(a) / pasX,
    vy = -Math.cos(a) / pasY,
    montee = Math.tan(h);
  /** @type {(x: number, y: number) => number} */
  const sol = (x, y) => {
    // altitude entre les centres des cases (interpolation bilinéaire)
    const x0 = Math.min(W - 2, x | 0),
      y0 = Math.min(N - 2, y | 0),
      fx = x - x0,
      fy = y - y0,
      i = y0 * W + x0;
    return (
      alt[i] * (1 - fx) * (1 - fy) + alt[i + 1] * fx * (1 - fy) + alt[i + W] * (1 - fx) * fy + alt[i + W + 1] * fx * fy
    );
  };
  const out = new Uint8Array(W * N);
  for (let y = 0; y < N; y++)
    for (let x = 0; x < W; x++) {
      const h0 = alt[y * W + x];
      // pente de la case (différences centrées) et éclairement : produit de la normale et de la direction du soleil
      const xa = Math.max(0, x - 1),
        xb = Math.min(W - 1, x + 1),
        ya = Math.max(0, y - 1),
        yb = Math.min(N - 1, y + 1);
      const gx = (alt[y * W + xb] - alt[y * W + xa]) / ((xb - xa) * pasX),
        gy = (alt[yb * W + x] - alt[ya * W + x]) / ((yb - ya) * pasY);
      const eclaire = Math.cos(h) * (-gx * Math.sin(a) + gy * Math.cos(a)) + Math.sin(h);
      let ombre = eclaire <= 0.02;
      // rayon vers le soleil, par pas de 15 m, jusqu'au bord de la grille
      for (let d = 15; !ombre; d += 15) {
        const x1 = x + vx * d,
          y1 = y + vy * d;
        if (x1 < 0 || y1 < 0 || x1 > W - 1 || y1 > N - 1) break;
        if (sol(x1, y1) > h0 + d * montee) ombre = true;
      }
      out[y * W + x] = ombre ? 1 : 0;
    }
  return out;
}
