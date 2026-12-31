/*
 * Outils communs aux scripts de génération des données (tools/donnees/*.mjs).
 * Mêmes constantes que l'appli (js/base/constantes.js ; un test vérifie qu'elles concordent).
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync, deflateSync, inflateSync } from 'node:zlib';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ICI = dirname(fileURLToPath(import.meta.url));
export const RACINE = join(ICI, '..', '..');

// Projection lon/lat -> coordonnées carte (1 unité = 10 m), emprise du relief et des calques de soleil.
export const BB = [6.84, 7.11, 45.385, 45.535];
export const KX = 7808.063,
  KY = 11114;
export const PRJ = (lo, la) => [+((lo - 6.85) * KX).toFixed(1), +((45.53 - la) * KY).toFixed(1)];
// Arrondi au dixième comme round(v, 1) de Python (valeur exacte du nombre, égalité vers le chiffre pair) :
// c'est ainsi qu'ont été produits les fichiers d'origine.
export function r1(v) {
  const s = Math.abs(v).toFixed(30),
    i = s.indexOf('.');
  const reste = s.slice(i + 2);
  if (/^50*$/.test(reste)) {
    const t = Math.trunc(Math.abs(v) * 10);
    return (Math.sign(v) * (t % 2 ? t + 1 : t)) / 10;
  }
  return +v.toFixed(1);
}
export const key = s =>
  String(s)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

export const lireJSON = f => JSON.parse(readFileSync(f, 'utf8'));
export const ecrireJSON = (f, v) => writeFileSync(f, JSON.stringify(v));

/*
 * Relief (MNT IGN, 1024 × 816 points sur l'emprise BB, soit environ 20 m par point).
 * Stocké dans mnt.bin.gz : flottants 32 bits petit-boutistes (altitude en mètres), ligne par ligne du nord au sud,
 * octets regroupés par rang (tous les 1ers octets, puis tous les 2es…) pour mieux se compresser. Valeurs exactes
 * du relief d'origine : les altitudes arrondies au mètre des fichiers servis sont ainsi retrouvées à l'identique.
 */
export const MNT_L = 1024,
  MNT_H = 816;
let mnt = null;
export function chargerMNT(f = join(ICI, 'mnt.bin.gz')) {
  if (mnt) return mnt;
  const b = gunzipSync(readFileSync(f));
  const n = MNT_L * MNT_H;
  if (b.length !== n * 4) throw new Error('mnt.bin.gz : taille inattendue');
  const o = Buffer.alloc(n * 4);
  for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) o[4 * i + k] = b[k * n + i];
  return (mnt = new Float32Array(o.buffer, o.byteOffset, n));
}
// Altitude (m) d'un point de carte, interpolée entre les 4 points du relief qui l'entourent (centres des pixels).
export function altitude(x, y) {
  const z = chargerMNT();
  const lo = x / KX + 6.85,
    la = 45.53 - y / KY;
  const fx = ((lo - BB[0]) / (BB[1] - BB[0])) * MNT_L - 0.5,
    fy = ((BB[3] - la) / (BB[3] - BB[2])) * MNT_H - 0.5;
  const x0 = Math.floor(fx),
    y0 = Math.floor(fy),
    tx = fx - x0,
    ty = fy - y0;
  const v = (i, j) => z[Math.min(MNT_H - 1, Math.max(0, j)) * MNT_L + Math.min(MNT_L - 1, Math.max(0, i))];
  return (
    v(x0, y0) * (1 - tx) * (1 - ty) +
    v(x0 + 1, y0) * tx * (1 - ty) +
    v(x0, y0 + 1) * (1 - tx) * ty +
    v(x0 + 1, y0 + 1) * tx * ty
  );
}

// Écriture PNG minimale (8 bits, RGB ou RGBA), sans dépendance.
const CRC = new Int32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c;
});
const crc32 = b => {
  let c = -1;
  for (const x of b) c = CRC[(c ^ x) & 255] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
};
const bloc = (t, d) => {
  const n = Buffer.alloc(4);
  n.writeUInt32BE(d.length);
  const td = Buffer.concat([Buffer.from(t, 'ascii'), d]);
  const c = Buffer.alloc(4);
  c.writeUInt32BE(crc32(td));
  return Buffer.concat([n, td, c]);
};
export function png(largeur, hauteur, canaux, pixels) {
  const ih = Buffer.alloc(13);
  ih.writeUInt32BE(largeur, 0);
  ih.writeUInt32BE(hauteur, 4);
  ih[8] = 8;
  ih[9] = canaux === 4 ? 6 : 2;
  const brut = Buffer.alloc((largeur * canaux + 1) * hauteur);
  for (let y = 0; y < hauteur; y++) {
    const o = y * (largeur * canaux + 1);
    brut[o] = 0;
    brut.set(pixels.subarray(y * largeur * canaux, (y + 1) * largeur * canaux), o + 1);
  }
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    bloc('IHDR', ih),
    bloc('IDAT', deflateSync(brut, { level: 9 })),
    bloc('IEND', Buffer.alloc(0))
  ]);
}

// Lecture PNG 8 bits (RGB ou RGBA, non entrelacé) : { largeur, hauteur, canaux, pixels }.
export function lirePNG(buf) {
  let o = 8,
    ih = null;
  const idat = [];
  while (o < buf.length) {
    const n = buf.readUInt32BE(o),
      t = buf.toString('ascii', o + 4, o + 8),
      d = buf.subarray(o + 8, o + 8 + n);
    if (t === 'IHDR') ih = d;
    if (t === 'IDAT') idat.push(d);
    o += 12 + n;
  }
  const largeur = ih.readUInt32BE(0),
    hauteur = ih.readUInt32BE(4),
    canaux = { 2: 3, 6: 4 }[ih[9]];
  if (ih[8] !== 8 || !canaux || ih[12]) throw new Error('PNG non pris en charge');
  const brut = inflateSync(Buffer.concat(idat)),
    ligne = largeur * canaux,
    px = new Uint8Array(ligne * hauteur);
  for (let y = 0; y < hauteur; y++) {
    const f = brut[y * (ligne + 1)],
      src = brut.subarray(y * (ligne + 1) + 1, (y + 1) * (ligne + 1)),
      o2 = y * ligne;
    for (let i = 0; i < ligne; i++) {
      const a = i >= canaux ? px[o2 + i - canaux] : 0,
        b = y ? px[o2 - ligne + i] : 0,
        c = y && i >= canaux ? px[o2 - ligne + i - canaux] : 0;
      const p = a + b - c,
        pa = Math.abs(p - a),
        pb = Math.abs(p - b),
        pc = Math.abs(p - c);
      const pred = [0, a, b, (a + b) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? b : c][f];
      px[o2 + i] = (src[i] + pred) & 255;
    }
  }
  return { largeur, hauteur, canaux, pixels: px };
}

// Lecture des options « --nom valeur » et « --drapeau ».
export function options(def) {
  const o = { ...def },
    a = process.argv.slice(2);
  for (let i = 0; i < a.length; i++) {
    const m = /^--([\w-]+)$/.exec(a[i]);
    if (!m) throw new Error('option inconnue : ' + a[i]);
    if (typeof def[m[1]] === 'boolean') o[m[1]] = true;
    else if (m[1] in def) o[m[1]] = a[++i];
    else throw new Error('option inconnue : ' + a[i]);
  }
  return o;
}
