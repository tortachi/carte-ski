/*
 * Génère, à partir du relief (mnt.bin.gz) :
 *  - relief.png : relief de la vue 3D, 512 × 408 (moyenne de 2 × 2 points du MNT), altitude en décimètres
 *    sur 16 bits (rouge = octet haut, vert = octet bas) ;
 *  - sun/oHHMM.png : calques d'ombre de 8:00 à 18:00 toutes les 30 min (pixel bleu nuit semi-transparent = ombre),
 *    pour le jour du milieu du séjour (js/00-saison.js), heure de Paris.
 *
 *   node tools/donnees/relief.mjs [--sortie tools/donnees/sortie] [--ecrire] [--jour AAAA-MM-JJ]
 *
 * Sans --ecrire, les fichiers vont dans tools/donnees/sortie/ ; --ecrire remplace ceux de la racine.
 * Ombre : un point est à l'ombre si le relief cache le soleil dans sa direction (lancer de rayon jusqu'à 15 km)
 * ou si la pente lui tourne le dos. Les calques d'origine sont retrouvés à 99 % des pixels près.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { BB, ICI, MNT_H, MNT_L, RACINE, chargerMNT, options, png } from './commun.mjs';
import { SAISON } from '../../js/00-saison.js';

export const L = MNT_L / 2,
  H = MNT_H / 2;
const RAD = Math.PI / 180;

// Relief moyenné 2 × 2 (grille des calques et de relief.png), en mètres, calculé en flottants 32 bits
// dans le même ordre que l'outil d'origine : relief.png est ainsi reproduit à l'identique.
export function reliefMoyen() {
  const z = chargerMNT(),
    f = Math.fround,
    h = new Float32Array(L * H);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < L; x++) {
      const i = 2 * y * MNT_L + 2 * x;
      h[y * L + x] = f(f(z[i] + z[i + 1]) + f(z[i + MNT_L] + z[i + MNT_L + 1])) / 4;
    }
  return h;
}
// Arrondi à l'entier, égalité vers le pair (comme numpy.round)
const arrondiPair = v => {
  const r = Math.round(v);
  return Math.abs(v % 1) === 0.5 && r % 2 ? r - 1 : r;
};

// Position du soleil (azimut depuis le nord, hauteur ; degrés), formules de la NOAA.
export function soleil(t, lat, lon) {
  const jd = t / 86400000 + 2440587.5,
    T = (jd - 2451545) / 36525;
  const L0 = (280.46646 + T * (36000.76983 + T * 0.0003032)) % 360,
    M = 357.52911 + T * (35999.05029 - 0.0001537 * T),
    e = 0.016708634 - T * (0.000042037 + 0.0000001267 * T);
  const C =
    Math.sin(M * RAD) * (1.914602 - T * (0.004817 + 0.000014 * T)) +
    Math.sin(2 * M * RAD) * (0.019993 - 0.000101 * T) +
    Math.sin(3 * M * RAD) * 0.000289;
  const om = 125.04 - 1934.136 * T,
    lam = L0 + C - 0.00569 - 0.00478 * Math.sin(om * RAD);
  const eps =
    23 + (26 + (21.448 - T * (46.815 + T * (0.00059 - T * 0.001813))) / 60) / 60 + 0.00256 * Math.cos(om * RAD);
  const dec = Math.asin(Math.sin(eps * RAD) * Math.sin(lam * RAD));
  const y = Math.tan((eps / 2) * RAD) ** 2;
  const eot =
    (4 / RAD) *
    (y * Math.sin(2 * L0 * RAD) -
      2 * e * Math.sin(M * RAD) +
      4 * e * y * Math.sin(M * RAD) * Math.cos(2 * L0 * RAD) -
      0.5 * y * y * Math.sin(4 * L0 * RAD) -
      1.25 * e * e * Math.sin(2 * M * RAD));
  const d = new Date(t),
    min = d.getUTCHours() * 60 + d.getUTCMinutes() + d.getUTCSeconds() / 60;
  const ha = (min + eot + 4 * lon) / 4 - 180;
  const zen = Math.acos(Math.sin(lat * RAD) * Math.sin(dec) + Math.cos(lat * RAD) * Math.cos(dec) * Math.cos(ha * RAD));
  const az =
    Math.atan2(Math.sin(ha * RAD), Math.cos(ha * RAD) * Math.sin(lat * RAD) - Math.tan(dec) * Math.cos(lat * RAD)) /
      RAD +
    180;
  return [az % 360, 90 - zen / RAD];
}

// Créneaux de 8:00 à 18:00 (heure de Paris) du jour donné : [minutes, azimut, hauteur].
export function creneaux(jour) {
  const lat = (BB[2] + BB[3]) / 2,
    lon = (BB[0] + BB[1]) / 2;
  const [a, m, j] = jour.split('-').map(Number);
  const midi = new Date(Date.UTC(a, m - 1, j, 12));
  const paris = +new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Paris',
    hour: 'numeric',
    hourCycle: 'h23'
  }).format(midi);
  const decalage = paris - 12; // 1 en hiver, 2 en été
  const out = [];
  for (let min = 480; min <= 1080; min += 30) {
    const [az, el] = soleil(Date.UTC(a, m - 1, j) + (min - decalage * 60) * 60000, lat, lon);
    out.push([min, Math.round(az * 10) / 10, Math.round(el * 10) / 10]);
  }
  return out;
}

// Masque d'ensoleillement (1 = au soleil) sur la grille L × H.
export function masque(h, az, el) {
  const px = ((BB[1] - BB[0]) / L) * 111320 * Math.cos(((BB[2] + BB[3]) / 2) * RAD),
    py = ((BB[3] - BB[2]) / H) * 111320;
  const sx = Math.sin(az * RAD),
    sy = -Math.cos(az * RAD),
    tg = Math.tan(el * RAD);
  let zmax = 0;
  for (const v of h) zmax = Math.max(zmax, v);
  const val = (x, y) => {
    const x0 = Math.floor(x),
      y0 = Math.floor(y),
      x1 = Math.min(x0 + 1, L - 1),
      y1 = Math.min(y0 + 1, H - 1),
      tx = x - x0,
      ty = y - y0;
    return (
      h[y0 * L + x0] * (1 - tx) * (1 - ty) +
      h[y0 * L + x1] * tx * (1 - ty) +
      h[y1 * L + x0] * (1 - tx) * ty +
      h[y1 * L + x1] * tx * ty
    );
  };
  const pas = Math.hypot(sx * px, sy * py);
  const out = new Uint8Array(L * H);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < L; x++) {
      const z = h[y * L + x];
      // la pente tourne-t-elle le dos au soleil ? (gradient centré, comme numpy.gradient)
      const xa = Math.max(0, x - 1),
        xb = Math.min(L - 1, x + 1),
        ya = Math.max(0, y - 1),
        yb = Math.min(H - 1, y + 1);
      const gx = (h[y * L + xb] - h[y * L + xa]) / ((xb - xa) * px),
        gy = (h[yb * L + x] - h[ya * L + x]) / ((yb - ya) * py);
      if (-gx * sx + gy * -sy + tg <= 0) continue;
      let ok = 1;
      for (let d = 1; ; d++) {
        const X = x + sx * d,
          Y = y + sy * d,
          D = d * pas;
        if (X < 0 || X > L - 1 || Y < 0 || Y > H - 1 || D > 15000 || z + D * tg > zmax) break;
        if (val(X, Y) > z + D * tg) {
          ok = 0;
          break;
        }
      }
      out[y * L + x] = ok;
    }
  return out;
}

export function reliefPNG(h) {
  const px = new Uint8Array(L * H * 3);
  for (let i = 0; i < L * H; i++) {
    const v = arrondiPair(Math.fround(h[i] * 10));
    px[3 * i] = v >> 8;
    px[3 * i + 1] = v & 255;
  }
  return png(L, H, 3, px);
}
export function ombrePNG(m) {
  const px = new Uint8Array(L * H * 4);
  for (let i = 0; i < L * H; i++) px.set([20, 35, 80, m[i] ? 0 : 110], 4 * i);
  return png(L, H, 4, px);
}
export const milieuSejour = () => {
  const a = Date.parse(SAISON.sejour.du),
    b = Date.parse(SAISON.sejour.au);
  return new Date((a + b) / 2).toISOString().slice(0, 10);
};

if (process.argv[1] === new URL(import.meta.url).pathname) {
  const o = options({ sortie: join(ICI, 'sortie'), ecrire: false, jour: '' });
  const dir = o.ecrire ? RACINE : o.sortie;
  mkdirSync(join(dir, 'sun'), { recursive: true });
  const h = reliefMoyen();
  writeFileSync(join(dir, 'relief.png'), reliefPNG(h));
  const jour = o.jour || milieuSejour();
  for (const [min, az, el] of creneaux(jour)) {
    const f = `o${String(Math.floor(min / 60)).padStart(2, '0')}${String(min % 60).padStart(2, '0')}.png`;
    writeFileSync(join(dir, 'sun', f), ombrePNG(masque(h, az, el)));
  }
  console.log(`relief.png et 21 calques d'ombre du ${jour} → ${dir}`);
}
