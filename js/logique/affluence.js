// @ts-check
/*
 * Affluence : files d'attente relevées dans les traces GPS de ce téléphone, et heures chargées connues de tous
 * (ouverture au village, déjeuner). Aucune donnée des stations. Pur calcul, testé dans tests/affluence.test.mjs.
 */
import { remonteesPrises } from './bilan-journee.js';
/** Une attente au départ d'une remontée : nom, heure d'arrivée dans la file (minutes), durée (secondes). @typedef {{ n: string, h: number, s: number }} Attente */
const PRES = 6, // 60 m autour de la gare du bas : la file
  TROU = 120, // secondes sans point : on ne sait pas
  LONGUE = 45 * 60; // au-delà, on déjeunait à côté
/** @type {(points: import('./rythme.js').PointTrace[], lignes: import('./bilan-journee.js').Ligne[]) => Attente[]} */
export function attentesDeLaTrace(points, lignes) {
  const parNom = new Map(lignes.map(l => [l.n, l]));
  return remonteesPrises(points, lignes).flatMap(({ n, i }) => {
    const l = parNom.get(n);
    if (!l) return [];
    const pres = Math.min(PRES, l.L / 40);
    let k = i;
    while (
      k > 0 &&
      points[k][0] - points[k - 1][0] <= TROU &&
      Math.hypot(points[k - 1][1] - l.s[0], points[k - 1][2] - l.s[1]) <= pres
    )
      k--;
    const s = points[i][0] - points[k][0];
    return s <= LONGUE ? [{ n, h: points[k][0] / 60, s }] : [];
  });
}
const AUTOUR = 45; // minutes : « vers 9 h 30 »
/** Attente moyenne (minutes) à cette remontée vers cette heure, et sur combien de passages ; null : jamais prise à cette heure. @type {(l: Attente[], n: string, h: number) => { min: number, fois: number } | null} */
export function attenteVers(l, n, h) {
  const ici = l.filter(a => a.n === n && Math.abs(a.h - h) <= AUTOUR);
  return ici.length ? { min: Math.round(ici.reduce((s, a) => s + a.s, 0) / ici.length / 60), fois: ici.length } : null;
}
/** Par remontée, l'heure ronde où l'on a le plus attendu. @type {(l: Attente[], n: string) => { heure: number, min: number }[]} */
export function attentesParHeure(l, n) {
  /** @type {Map<number, number[]>} */
  const heures = new Map();
  for (const a of l)
    if (a.n === n) heures.set(Math.floor(a.h / 60), [...(heures.get(Math.floor(a.h / 60)) ?? []), a.s]);
  return [...heures]
    .map(([heure, s]) => ({ heure, min: Math.round(s.reduce((x, y) => x + y, 0) / s.length / 60) }))
    .sort((a, b) => a.heure - b.heure);
}
// Heures chargées, règle générale : les cours et les groupes partent du village entre 9 h et 10 h, et tout le monde déjeune à midi
const VILLAGE = [540, 615],
  DEJEUNER = [710, 825];
/** @type {(h: number) => boolean} */
export const departCharge = h => h >= VILLAGE[0] && h <= VILLAGE[1];
/** Arriver au restaurant à cette heure, c'est arriver avec tout le monde. @type {(h: number) => boolean} */
export const pleinMidi = h => h > DEJEUNER[0] && h < DEJEUNER[1];
/** Assez près du déjeuner pour en parler. @type {(h: number) => boolean} */
export const autourDeMidi = h => h >= 630 && h < 870;
