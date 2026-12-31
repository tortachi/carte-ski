// @ts-check
/*
 * Une trace GPS racontée : remontées prises, descentes, temps à skis, assis et à l'arrêt.
 * Une remontée est reconnue quand la trace va du bas au haut de sa ligne sans la quitter ; ce qui se passe entre deux
 * remontées est une descente si l'on y perd assez d'altitude. Pur calcul, testé dans tests/bilan-journee.test.mjs.
 */
/** @typedef {import('./rythme.js').PointTrace} PointTrace */
/** s : ligne, du bas vers le haut (unités de 10 m). @typedef {{ n: string, t: string, L: number, s: number[] }} Ligne */
/** Remontée prise : de i à j dans la trace. @typedef {{ n: string, i: number, j: number, ecart: number }} Montee */
/**
 * Temps en secondes ; perdu : sans GPS, on ne sait pas.
 * @typedef {{ remontees: string[], descentes: number, ski: number, assis: number, arret: number, perdu: number }} BilanJournee
 */
const PRES = 6, // 60 m : assez près d'une gare
  LARGE = 6, // écart à la ligne au-delà duquel on n'est pas dessus
  TROU = 120, // secondes sans point : on ne sait pas ce qui s'est passé
  FENETRE = 15, // secondes de part et d'autre, pour juger si l'on bouge : sur place, le GPS tremble
  ARRET = 0.6, // m/s
  LENT = 0.7, // m/s, arrêts en ligne compris
  RAPIDE = 14, // m/s : le funiculaire en fait 12
  DESCENTE = 40; // mètres perdus pour compter une descente

/** Distance d'un point à une ligne brisée. @type {(x: number, y: number, s: number[]) => number} */
function ecartLigne(x, y, s) {
  let d = Infinity;
  for (let i = 2; i < s.length; i += 2) {
    const vx = s[i] - s[i - 2],
      vy = s[i + 1] - s[i - 1],
      l2 = vx * vx + vy * vy,
      u = l2 ? Math.max(0, Math.min(1, ((x - s[i - 2]) * vx + (y - s[i - 1]) * vy) / l2)) : 0;
    d = Math.min(d, Math.hypot(s[i - 2] + u * vx - x, s[i - 1] + u * vy - y));
  }
  return d;
}
/** Tous les passages du premier au dernier point d'une ligne : bas et haut d'une remontée, haut et bas d'une piste. @type {(points: PointTrace[], l: Ligne, lent?: number, rapide?: number) => Montee[]} */
export function traversees(points, l, lent = LENT, rapide = RAPIDE) {
  const { s } = l,
    // un petit téléski : ses deux gares ne doivent pas se confondre
    pres = Math.min(PRES, l.L / 40),
    [x0, y0] = s,
    [x1, y1] = s.slice(-2);
  /** @type {Montee[]} */
  const out = [];
  let bas = -1,
    somme = 0;
  points.forEach(([t, x, y], i) => {
    // le dernier point près de la gare du bas : la file d'attente n'est pas du temps assis
    if (Math.hypot(x - x0, y - y0) <= pres) return void ([bas, somme] = [i, 0]);
    if (bas < 0) return;
    const d = ecartLigne(x, y, s);
    if (d > LARGE) return void (bas = -1);
    somme += d;
    if (Math.hypot(x - x1, y - y1) > pres) return;
    const v = l.L / Math.max(1, t - points[bas][0]);
    if (v >= lent && v <= rapide) out.push({ n: l.n, i: bas, j: i, ecart: somme / (i - bas) });
    bas = -1;
  });
  return out;
}
/** Remontées prises, dans l'ordre. Deux lignes parallèles : la plus proche de la trace. @type {(points: PointTrace[], lignes: Ligne[]) => Montee[]} */
export function remonteesPrises(points, lignes) {
  /** @type {Montee[]} */
  const gardees = [];
  const toutes = lignes.filter(l => l.t !== 'Tapis').flatMap(l => traversees(points, l));
  for (const m of toutes.sort((a, b) => a.ecart - b.ecart))
    if (!gardees.some(g => m.i < g.j && g.i < m.j)) gardees.push(m);
  return gardees.sort((a, b) => a.i - b.i);
}
/**
 * @param {PointTrace[]} points
 * @param {Ligne[]} lignes
 * @param {(x: number, y: number) => number} altitude
 * @returns {BilanJournee}
 */
export function raconterJournee(points, lignes, altitude) {
  const montees = remonteesPrises(points, lignes);
  /** @type {BilanJournee} */
  const b = { remontees: montees.map(m => m.n), descentes: 0, ski: 0, assis: 0, arret: 0, perdu: 0 };
  let de = 0;
  for (const m of montees) {
    entreDeux(points, de, m.i, altitude, b);
    b.assis += points[m.j][0] - points[m.i][0];
    de = m.j;
  }
  entreDeux(points, de, points.length - 1, altitude, b);
  return b;
}
/** Entre deux remontées. @type {(points: PointTrace[], de: number, a: number, altitude: (x: number, y: number) => number, b: BilanJournee) => void} */
function entreDeux(points, de, a, altitude, b) {
  if (a <= de) return;
  let haut = -Infinity,
    chute = 0;
  for (let i = de; i <= a; i++) {
    const z = altitude(points[i][1], points[i][2]);
    haut = Math.max(haut, z);
    chute = Math.max(chute, haut - z);
  }
  const descente = chute >= DESCENTE;
  if (descente) b.descentes++;
  for (let i = de + 1, g = de, d = de; i <= a; i++) {
    const dt = points[i][0] - points[i - 1][0];
    if (dt <= 0) continue;
    if (dt > TROU) {
      b.perdu += dt;
      continue;
    }
    while (g < i - 1 && points[i][0] - points[g][0] > FENETRE) g++;
    while (d < i || (d < a && points[d + 1][0] - points[i][0] <= FENETRE)) d++;
    const duree = points[d][0] - points[g][0],
      bouge = duree > 0 && (Math.hypot(points[d][1] - points[g][1], points[d][2] - points[g][2]) * 10) / duree >= ARRET;
    // sans descente (à pied au village, en navette), on bouge mais on ne skie pas
    if (bouge && descente) b.ski += dt;
    else if (!bouge) b.arret += dt;
  }
}
