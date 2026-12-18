// @ts-check
/*
 * Risque de fermeture des remontées exposées à cause du vent, d'après les rafales prévues aux sommets
 * (Open-Meteo, déjà chargées pour l'écran Météo). C'est une estimation : les textes affichés restent au
 * conditionnel (« peut fermer »). Sans affichage ni état global, testé dans Node.
 */

// Rafales en km/h : au-delà de SEUIL_MODERE on prévient, au-delà de SEUIL_FORT on calcule aussi l'heure
// limite « si les liaisons ferment », MARGE_VENT minutes avant l'heure du coup de vent.
export const SEUIL_MODERE = 45;
export const SEUIL_FORT = 60;
export const MARGE_VENT = 30;
// Une prévision reçue le matin prévient encore l'après-midi (souvent sans réseau) : mieux vaut une alerte datée que
// pas d'alerte. Au-delà de PREVISION_ANCIENNE (minutes), son âge est affiché ; au-delà d'un jour, elle est ignorée.
export const PREVISION_ANCIENNE = 180;
export const AGE_MAX_PREVISION = 24 * 60;
// heures de ski regardées (heure pleine de début de chaque créneau)
const HEURES = [9, 10, 11, 12, 13, 14, 15, 16];

/**
 * @typedef {object} RisqueVent
 * @property {0|1|2} niveau 0 aucun, 1 modéré (on prévient), 2 fort (deuxième heure limite)
 * @property {number} [heure] heure (minutes) du premier créneau au niveau indiqué
 * @property {number} [rafale] rafale prévue à cette heure, km/h
 * @property {number} [des] niveau 2 : à partir de cette heure (minutes), compter les remontées exposées fermées
 */

/**
 * @param {(heure: number) => number | null} rafaleA rafale prévue (km/h) pour l'heure pleine donnée, ou null
 * @param {number} minutes heure actuelle, en minutes depuis minuit
 * @param {number} agePrevision âge de la prévision, en minutes
 * @returns {RisqueVent}
 */
export function risqueVent(rafaleA, minutes, agePrevision) {
  if (!(agePrevision >= 0 && agePrevision <= AGE_MAX_PREVISION)) return { niveau: 0 };
  // le créneau en cours compte encore (à 14 h 20, celui de 14 h)
  const restantes = HEURES.filter(h => (h + 1) * 60 > minutes);
  /** @type {RisqueVent} */
  let modere = { niveau: 0 };
  for (const h of restantes) {
    const r = rafaleA(h);
    if (typeof r !== 'number' || !isFinite(r)) continue;
    if (r >= SEUIL_FORT) return { niveau: 2, heure: h * 60, rafale: r, des: h * 60 - MARGE_VENT };
    if (r >= SEUIL_MODERE && !modere.niveau) modere = { niveau: 1, heure: h * 60, rafale: r };
  }
  return modere;
}

/**
 * Masque des remontées exposées au vent, indexé comme la liste des remontées.
 * @param {{ n: string }[]} remontees
 * @param {Set<string>} exposees noms « clés » (minuscules sans accents, voir cle)
 * @param {(s: string) => string} cle
 */
export function masqueExposees(remontees, exposees, cle) {
  const m = new Uint8Array(remontees.length);
  remontees.forEach((l, i) => (m[i] = exposees.has(cle(l.n)) ? 1 : 0));
  return m;
}
