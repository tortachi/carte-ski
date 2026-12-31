// @ts-check
/*
 * Froid et vent : température ressentie, direction du vent.
 * Pur calcul, testé dans tests/confort.test.mjs.
 */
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
