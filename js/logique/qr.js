// @ts-check
/*
 * QR code (mode octets, correction L, versions 1 à 20) : montrer un lien à l'autre sans réseau ni messagerie.
 * D'après la norme ISO/IEC 18004. Pur calcul, testé dans tests/qr.test.mjs.
 */
// par version : octets de correction par bloc, nombre de blocs (correction L)
const CORRECTION = [7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28];
const BLOCS = [1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8];

/** Modules disponibles pour les données et la correction. @type {(v: number) => number} */
function modulesUtiles(v) {
  let n = (16 * v + 128) * v + 64;
  if (v >= 2) {
    const a = Math.floor(v / 7) + 2;
    n -= (25 * a - 10) * a - 55;
    if (v >= 7) n -= 36;
  }
  return n;
}
/** Produit dans le corps à 256 éléments (polynôme 0x11d). @type {(x: number, y: number) => number} */
function produit(x, y) {
  let z = 0;
  for (let i = 7; i >= 0; i--) {
    z = (z << 1) ^ ((z >>> 7) * 0x11d);
    z ^= ((y >>> i) & 1) * x;
  }
  return z;
}
/** Octets de correction (Reed-Solomon) d'un bloc. @type {(data: number[], degre: number) => number[]} */
function reedSolomon(data, degre) {
  const div = new Array(degre).fill(0);
  div[degre - 1] = 1;
  let racine = 1;
  for (let i = 0; i < degre; i++) {
    for (let j = 0; j < degre; j++) div[j] = produit(div[j], racine) ^ (div[j + 1] ?? 0);
    racine = produit(racine, 2);
  }
  /** @type {number[]} */
  const r = new Array(degre).fill(0);
  for (const b of data) {
    const f = b ^ /** @type {number} */ (r.shift());
    r.push(0);
    div.forEach((c, i) => (r[i] ^= produit(c, f)));
  }
  return r;
}
/** Texte → version et octets, correction comprise, dans l'ordre d'écriture. @type {(texte: string) => { v: number, octets: number[] } | null} */
function coder(texte) {
  const src = [...new TextEncoder().encode(texte)];
  for (let v = 1; v <= CORRECTION.length; v++) {
    const total = modulesUtiles(v) >> 3,
      nb = BLOCS[v - 1],
      ec = CORRECTION[v - 1],
      utile = total - nb * ec,
      long = v < 10 ? 8 : 16;
    if (4 + long + src.length * 8 > utile * 8) continue;
    /** @type {number[]} */
    const bits = [];
    const ajouter = (/** @type {number} */ x, /** @type {number} */ n) => {
      for (let i = n - 1; i >= 0; i--) bits.push((x >>> i) & 1);
    };
    ajouter(4, 4);
    ajouter(src.length, long);
    src.forEach(b => ajouter(b, 8));
    ajouter(0, Math.min(4, utile * 8 - bits.length));
    ajouter(0, (8 - (bits.length % 8)) % 8);
    for (let p = 0xec; bits.length < utile * 8; p ^= 0xec ^ 0x11) ajouter(p, 8);
    const data = Array.from({ length: utile }, (_, i) =>
      bits.slice(i * 8, i * 8 + 8).reduce((a, b) => (a << 1) | b, 0)
    );
    const courts = nb - (total % nb),
      tc = Math.floor(total / nb) - ec;
    /** @type {{ d: number[], e: number[] }[]} */
    const blocs = [];
    for (let i = 0, k = 0; i < nb; i++) {
      const d = data.slice(k, (k += tc + (i < courts ? 0 : 1)));
      blocs.push({ d, e: reedSolomon(d, ec) });
    }
    const octets = [];
    for (let i = 0; i <= tc; i++) for (const b of blocs) if (i < b.d.length) octets.push(b.d[i]);
    for (let i = 0; i < ec; i++) for (const b of blocs) octets.push(b.e[i]);
    return { v, octets };
  }
  return null;
}
/** Centres des motifs d'alignement. @type {(v: number) => number[]} */
function alignements(v) {
  if (v === 1) return [];
  const n = Math.floor(v / 7) + 2,
    pas = Math.ceil((v * 4 + 4) / (n * 2 - 2)) * 2;
  const r = [6];
  for (let p = v * 4 + 10; r.length < n; p -= pas) r.splice(1, 0, p);
  return r;
}
/** Condition d'inversion de chaque masque. @type {((x: number, y: number) => boolean)[]} */
const MASQUES = [
  (x, y) => (x + y) % 2 === 0,
  (x, y) => y % 2 === 0,
  x => x % 3 === 0,
  (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
  (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
  (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0
];
/** Pénalité simplifiée : longues suites et carrés d'une même couleur, déséquilibre. @type {(m: boolean[][]) => number} */
function penalite(m) {
  const n = m.length;
  let p = 0,
    noirs = 0;
  for (const lire of [
    (/** @type {number} */ a, /** @type {number} */ b) => m[a][b],
    (/** @type {number} */ a, /** @type {number} */ b) => m[b][a]
  ])
    for (let a = 0; a < n; a++)
      for (let b = 1, suite = 1; b < n; b++) {
        suite = lire(a, b) === lire(a, b - 1) ? suite + 1 : 1;
        if (suite === 5) p += 3;
        else if (suite > 5) p++;
      }
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      if (m[y][x]) noirs++;
      if (x && y && m[y][x] === m[y][x - 1] && m[y][x] === m[y - 1][x] && m[y][x] === m[y - 1][x - 1]) p += 3;
    }
  return p + Math.floor(Math.abs((noirs * 20) / (n * n) - 10)) * 10;
}
/** Carré de modules (true : noir), sans marge ; null si le texte est trop long. @type {(texte: string) => boolean[][] | null} */
export function qr(texte) {
  const c = coder(texte);
  if (!c) return null;
  const { v, octets } = c,
    n = v * 4 + 17,
    /** @type {boolean[][]} */
    m = Array.from({ length: n }, () => new Array(n).fill(false)),
    /** @type {boolean[][]} */
    fixe = Array.from({ length: n }, () => new Array(n).fill(false));
  const poser = (/** @type {number} */ x, /** @type {number} */ y, /** @type {boolean} */ noir) => {
    if (x < 0 || y < 0 || x >= n || y >= n) return;
    m[y][x] = noir;
    fixe[y][x] = true;
  };
  for (let i = 0; i < n; i++) {
    poser(6, i, i % 2 === 0);
    poser(i, 6, i % 2 === 0);
  }
  for (const [cx, cy] of [
    [3, 3],
    [n - 4, 3],
    [3, n - 4]
  ])
    for (let dy = -4; dy <= 4; dy++)
      for (let dx = -4; dx <= 4; dx++) {
        const d = Math.max(Math.abs(dx), Math.abs(dy));
        poser(cx + dx, cy + dy, d !== 2 && d !== 4);
      }
  const al = alignements(v),
    fin = al.length - 1;
  al.forEach((cx, i) =>
    al.forEach((cy, j) => {
      if ((!i && !j) || (!i && j === fin) || (i === fin && !j)) return;
      for (let dy = -2; dy <= 2; dy++)
        for (let dx = -2; dx <= 2; dx++) poser(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    })
  );
  const format = (/** @type {number} */ masque) => {
    const data = (1 << 3) | masque; // 1 : correction L
    let r = data;
    for (let i = 0; i < 10; i++) r = (r << 1) ^ ((r >>> 9) * 0x537);
    const bits = ((data << 10) | r) ^ 0x5412,
      bit = (/** @type {number} */ i) => ((bits >>> i) & 1) === 1;
    for (let i = 0; i <= 5; i++) poser(8, i, bit(i));
    poser(8, 7, bit(6));
    poser(8, 8, bit(7));
    poser(7, 8, bit(8));
    for (let i = 9; i < 15; i++) poser(14 - i, 8, bit(i));
    for (let i = 0; i < 8; i++) poser(n - 1 - i, 8, bit(i));
    for (let i = 8; i < 15; i++) poser(8, n - 15 + i, bit(i));
    poser(8, n - 8, true);
  };
  format(0);
  if (v >= 7) {
    let r = v;
    for (let i = 0; i < 12; i++) r = (r << 1) ^ ((r >>> 11) * 0x1f25);
    const bits = (v << 12) | r;
    for (let i = 0; i < 18; i++) {
      const b = ((bits >>> i) & 1) === 1,
        a = n - 11 + (i % 3),
        o = Math.floor(i / 3);
      poser(a, o, b);
      poser(o, a, b);
    }
  }
  let i = 0;
  for (let droite = n - 1; droite >= 1; droite -= 2) {
    if (droite === 6) droite = 5;
    for (let k = 0; k < n; k++)
      for (let j = 0; j < 2; j++) {
        const x = droite - j,
          y = ((droite + 1) & 2) === 0 ? n - 1 - k : k;
        if (fixe[y][x] || i >= octets.length * 8) continue;
        m[y][x] = ((octets[i >>> 3] >>> (7 - (i & 7))) & 1) === 1;
        i++;
      }
  }
  const masquer = (/** @type {number} */ k) => {
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (!fixe[y][x] && MASQUES[k](x, y)) m[y][x] = !m[y][x];
  };
  let meilleur = 0,
    min = Infinity;
  for (let k = 0; k < 8; k++) {
    masquer(k);
    format(k);
    const p = penalite(m);
    if (p < min) [min, meilleur] = [p, k];
    masquer(k);
  }
  masquer(meilleur);
  format(meilleur);
  return m;
}
/** Tracé SVG des modules noirs, marge blanche de 4 comprise. @type {(texte: string) => { d: string, n: number } | null} */
export function qrSvg(texte) {
  const m = qr(texte);
  return (
    m && {
      d: m.flatMap((l, y) => l.flatMap((b, x) => (b ? [`M${x + 4} ${y + 4}h1v1h-1z`] : []))).join(''),
      n: m.length + 8
    }
  );
}
