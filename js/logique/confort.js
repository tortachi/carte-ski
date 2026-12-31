// @ts-check
/*
 * Froid, vent, soleil : température ressentie, direction du vent, lever et coucher du soleil, tenue conseillée.
 * Pur calcul, testé dans tests/confort.test.mjs.
 */
import { positionSoleil } from './soleil.js';

/** Température ressentie (indice de refroidissement éolien, valable sous 10 °C avec du vent). @type {(t: number, vent: number) => number} */
export function ressenti(t, vent) {
  if (t > 10 || vent < 4.8) return t;
  const v = Math.pow(vent, 0.16);
  return Math.min(t, 13.12 + 0.6215 * t - 11.37 * v + 0.3965 * t * v);
}
const DIRECTIONS = [
  'du nord',
  'du nord-est',
  'de l’est',
  'du sud-est',
  'du sud',
  'du sud-ouest',
  'de l’ouest',
  'du nord-ouest'
];
const ABRITES = ['sud', 'sud-ouest', 'ouest', 'nord-ouest', 'nord', 'nord-est', 'est', 'sud-est'];
/** Rang de 0 (nord) à 7 (nord-ouest). @type {(deg: number) => number} */
const rang = deg => (Math.round(deg / 45) + 8) % 8;
/** D'où vient le vent. @type {(deg: number) => string} */
export const directionVent = deg => DIRECTIONS[rang(deg)];
/** Le versant que la montagne protège : celui qui tourne le dos au vent. @type {(deg: number) => string} */
export const versantAbrite = deg => ABRITES[rang(deg)];
/** Lever et coucher en minutes, sur un horizon plat. @type {(jour: string) => { lever: number, coucher: number }} */
export function leverCoucher(jour) {
  const HAUTEUR = -0.83; // bord du soleil et réfraction
  let lever = -1,
    coucher = -1;
  for (let m = 1; m < 1440; m++) {
    const avant = positionSoleil(jour, m - 1)[1] >= HAUTEUR,
      apres = positionSoleil(jour, m)[1] >= HAUTEUR;
    if (!avant && apres) lever = m;
    if (avant && !apres) coucher = m;
  }
  return { lever, coucher };
}
/** Quoi mettre, d'après le plus froid ressenti et les UV. @type {(froid: number, uv: number | null, neige: number) => string[]} */
export function tenue(froid, uv, neige) {
  const t = [];
  if (froid <= -20) t.push('Grand froid : cagoule, masque, sous-gants, et une pause au chaud toutes les heures.');
  else if (froid <= -10) t.push('Couche chaude, tour de cou et bons gants.');
  else if (froid <= 0) t.push('Une couche intermédiaire et des gants.');
  else t.push('Doux : une veste légère suffit, avec une couche dans le sac.');
  if (uv !== null && uv >= 3)
    t.push(
      `Indice UV ${Math.round(uv)}, plus fort encore sur la neige : crème et protection des yeux, à remettre à midi.`
    );
  if (neige >= 2) t.push('Il neige : masque pour temps couvert et veste imperméable.');
  return t;
}
