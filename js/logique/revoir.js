// @ts-check
/*
 * « Revoir sa journée » : une trace GPS devient un film court. Les arrêts (repas, file d'attente) et les trous du GPS sont
 * resserrés, le reste garde ses proportions. Pur calcul, testé dans tests/revoir.test.mjs.
 */
/** @typedef {import('./rythme.js').PointTrace} PointTrace */
/**
 * points : la trace ; t : moment de chaque point dans le film, en secondes vécues ; tot : durée vécue, arrêts resserrés ;
 * duree : durée du film à vitesse normale, en secondes.
 * @typedef {{ points: PointTrace[], t: number[], tot: number, duree: number }} Film
 */
const ARRET = 0.6, // m/s : en dessous, le GPS tremble sur place
  ARRET_MAX = 20, // secondes gardées d'un arrêt, aussi long soit-il
  TROU = 120, // secondes sans point : on ne sait pas ce qui s'est passé
  VITESSE_MAX = 30, // m/s : au-delà, une erreur du GPS
  ACCELERE = 150; // une heure de ski en 24 secondes

const metres = (/** @type {PointTrace} */ a, /** @type {PointTrace} */ b) => Math.hypot(b[1] - a[1], b[2] - a[2]) * 10;

/** @param {PointTrace[]} points @returns {Film | null} null : pas assez de points pour un film */
export function filmer(points) {
  if (points.length < 2) return null;
  const t = [0];
  let arret = 0;
  for (let i = 1; i < points.length; i++) {
    const dt = Math.max(0, points[i][0] - points[i - 1][0]);
    let garde = Math.min(dt, TROU);
    if (dt > TROU) garde = ARRET_MAX;
    else if (metres(points[i - 1], points[i]) < ARRET * dt) {
      garde = Math.min(dt, ARRET_MAX - arret);
      arret += garde;
    } else arret = 0;
    t.push(t[i - 1] + garde);
  }
  const tot = t[t.length - 1];
  return tot ? { points, t, tot, duree: Math.min(90, Math.max(15, tot / ACCELERE)) } : null;
}
/**
 * Ce qu'il faut montrer à l'avancement f (0 à 1) : dernier point passé, position, heure (secondes depuis minuit) et vitesse.
 * @param {Film} film
 * @param {number} f
 */
export function imageDuFilm({ points, t, tot }, f) {
  const w = Math.min(1, Math.max(0, f)) * tot;
  let bas = 0,
    haut = t.length - 1;
  while (haut - bas > 1) {
    const m = (bas + haut) >> 1;
    if (t[m] <= w) bas = m;
    else haut = m;
  }
  const a = points[bas],
    b = points[haut],
    u = t[haut] > t[bas] ? Math.min(1, (w - t[bas]) / (t[haut] - t[bas])) : 1;
  const mi = (/** @type {number} */ k) => a[k] + u * (b[k] - a[k]);
  return { i: u === 1 ? haut : bas, sec: mi(0), x: mi(1), y: mi(2), kmh: vitesseAutour(points, bas) };
}
// Moyenne sur les points voisins : d'un point à l'autre, le GPS saute de 0 à 80 km/h
/** @type {(points: PointTrace[], i: number) => number | null} */
function vitesseAutour(points, i) {
  let m = 0,
    s = 0;
  for (let k = Math.max(1, i - 1); k <= Math.min(points.length - 1, i + 2); k++) {
    const dt = points[k][0] - points[k - 1][0],
      d = metres(points[k - 1], points[k]);
    if (dt <= 0 || dt > TROU || d / dt > VITESSE_MAX) continue;
    m += d;
    s += dt;
  }
  return s ? (m / s) * 3.6 : null;
}
