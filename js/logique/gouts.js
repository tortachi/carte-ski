// @ts-check
/*
 * Préférences de trajet : au lieu du plus rapide, plus de ski, moins de remontées, les pistes au soleil, les
 * noires, les pistes faciles, pas de long plat, ou le moins de ski possible. Chaque partie du trajet compte alors plus ou moins que sa durée réelle ; l'heure d'arrivée, elle, reste la vraie.
 * Pistes et remontées évitées : jamais prises. Pur calcul, testé dans tests/logique.test.mjs.
 */
/** @typedef {'rapide' | 'descente' | 'remontees' | 'soleil' | 'noires' | 'douces' | 'plats' | 'peuski'} Gout */
/** Indices des pistes et des remontées à ne pas prendre. @typedef {{ pistes: Set<number>, remontees: Set<number> }} Evites */

// Montée supplémentaire « comptée » pour chaque remontée quand on veut en prendre moins (secondes)
const CHARGE_REMONTEE = 1200;
const SOLEIL_DEBUT = 480, // p.sun : un chiffre (0 ombre, 9 plein soleil) par demi-heure, de 8 h à 18 h
  SOLEIL_PAS = 30;
/** Soleil sur une piste à cette heure, de 0 à 1. @type {(sun: string | undefined, minutes: number) => number} */
export function soleilPiste(sun, minutes) {
  const i = Math.round((minutes - SOLEIL_DEBUT) / SOLEIL_PAS);
  return sun && i >= 0 && i < sun.length ? +sun[i] / 9 : 0;
}
const PENTE_PLATE = 0.05; // en dessous, on perd sa vitesse et l'on pousse
/** Partie de piste trop plate pour glisser. @type {(G: import('./reseau.js').Reseau, j: number) => boolean} */
export const estPlat = (G, j) => G.ty[j] === 0 && G.Z[G.fr[j]] - G.Z[G.to[j]] < PENTE_PLATE * G.ln[j];
/**
 * Poids d'une partie du trajet dans le choix, à partir de sa durée c (secondes) ; sans préférence, sa durée.
 * @param {Gout | undefined} gout
 * @param {number} type type d'arête (js/logique/reseau.js)
 * @param {number} c
 * @param {number} minutes heure de passage
 * @param {string} [sun] ensoleillement de la piste
 * @param {string} [couleur] couleur de la piste
 * @param {boolean} [plat] partie trop plate pour glisser
 */
export function poids(gout, type, c, minutes, sun, couleur, plat) {
  if (!gout || gout === 'rapide') return c;
  const piste = type === 0;
  if (gout === 'descente') return piste ? c * 0.25 : type === 1 ? c : c * 2.5;
  if (gout === 'remontees') return [1, 3].includes(type) ? c + CHARGE_REMONTEE : [4, 6].includes(type) ? c * 2 : c;
  if (gout === 'noires') return piste ? c * (couleur === 'n' ? 0.2 : 1.3) : type === 1 ? c : c * 2;
  if (gout === 'douces') return piste ? c * ({ v: 0.6, b: 1, r: 4 }[couleur || ''] ?? 8) : c;
  if (gout === 'plats') return piste ? c * (plat ? 6 : 1) : type === 2 ? c * 3 : c;
  // raccords à pied et hors-piste compris : à skis aux pieds, tout compte
  if (gout === 'peuski') return piste || type === 5 ? c * 12 : c;
  return piste ? c * (3 - 2.75 * soleilPiste(sun, minutes)) : type === 1 ? c : c * 2.5;
}
