/*
 * Relief du domaine (relief.png : altitude de chaque point d'une grille de GW × GH, codée dans les couleurs
 * rouge et vert), et conversions de coordonnées. Utilisé par la météo, le GPS, le SOS et la vue 3D.
 */
import { BB, KX, KY, PRJ } from '../base/constantes.js';
export const loadImg = u =>
  new Promise((ok, ko) => {
    const i = new Image();
    i.onload = () => ok(i);
    i.onerror = () => ko(new Error(u));
    i.src = u;
  });
export const GW = 512,
  GH = 408,
  EX = 1.25;
export const [XW, ZN] = PRJ(BB[0], BB[3]),
  [XE, ZS] = PRJ(BB[1], BB[2]);
export async function loadHeights() {
  const im = await loadImg('relief.png');
  const c = document.createElement('canvas');
  c.width = GW;
  c.height = GH;
  const x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(im, 0, 0);
  const d = x.getImageData(0, 0, GW, GH).data;
  const H = new Uint16Array(GW * GH);
  for (let i = 0; i < H.length; i++) H[i] = (d[i * 4] << 8) | d[i * 4 + 1];
  return H;
}
// coordonnées de carte → [longitude, latitude]
export const unPRJ = (x, y) => [x / KX + 6.85, 45.53 - y / KY];
export const ASP = a => (a < 0 ? '—' : ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'][Math.round(a / 45) % 8]);
export let HM = null;
export async function heights() {
  if (!HM) HM = await loadHeights();
  return HM;
}
export const zAt = (x, y) => {
  if (!HM) return 0;
  const c = Math.max(0, Math.min(GW - 1.001, ((x - XW) / (XE - XW)) * (GW - 1))),
    r = Math.max(0, Math.min(GH - 1.001, ((y - ZN) / (ZS - ZN)) * (GH - 1)));
  const c0 = c | 0,
    r0 = r | 0,
    fc = c - c0,
    fr = r - r0,
    g = (a, b) => HM[b * GW + a] / 10;
  return (
    g(c0, r0) * (1 - fc) * (1 - fr) +
    g(c0 + 1, r0) * fc * (1 - fr) +
    g(c0, r0 + 1) * (1 - fc) * fr +
    g(c0 + 1, r0 + 1) * fc * fr
  );
};
