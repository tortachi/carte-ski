// @ts-check
/*
 * Risque d'avalanche de Météo-France, sans accès à la page : vérifie le fichier publié et choisit ce qui vaut
 * pour aujourd'hui. Un bulletin périmé ne dit plus rien, sauf la tendance qu'il annonçait pour ce jour-là.
 */
/** Tignes et Val d'Isère sont dans le massif Haute-Tarentaise ; le domaine touche les deux autres. */
const MASSIFS = [
  { id: '6', n: 'Haute-Tarentaise' },
  { id: '10', n: 'Vanoise' },
  { id: '11', n: 'Haute-Maurienne' }
];
export const NIVEAUX = ['', 'faible', 'limité', 'marqué', 'fort', 'très fort'];

/**
 * @typedef {object} Bulletin
 * @property {number} emis instant d'émission (ms)
 * @property {number} fin fin de validité (ms)
 * @property {number} risque de 1 à 5, le plus fort de la journée
 * @property {number} bas niveau sous l'altitude
 * @property {number} [haut] niveau au-dessus de l'altitude
 * @property {number} [altitude] en mètres
 * @property {string} resume
 * @property {{ jour: string, risque: number }} [suite] tendance du lendemain
 */
/** @typedef {Record<string, Bulletin>} Bulletins */
/** @typedef {{ n: string, risque: number, emis: number, bulletin?: Bulletin }} Risque sans bulletin : simple tendance */

/** @type {(v: any) => boolean} */
const niveau = v => Number.isInteger(v) && v >= 1 && v <= 5;

/**
 * Bulletins des trois massifs ; un bulletin abîmé est ignoré.
 * @param {any} json fichier publié
 * @returns {Bulletins | null} null si ce n'est pas le bon fichier
 */
export function lireBulletins(json) {
  if (json?.format !== 'bulletins' || json.version !== 1 || typeof json.avalanche !== 'object' || !json.avalanche)
    return null;
  /** @type {Bulletins} */
  const out = {};
  for (const { id } of MASSIFS) {
    const b = json.avalanche[id],
      emis = Date.parse(b?.emis),
      fin = Date.parse(b?.fin);
    if (!b || !(emis > 0) || !(fin > emis) || !niveau(b.risque) || !niveau(b.bas)) continue;
    out[id] = { emis, fin, risque: b.risque, bas: b.bas, resume: String(b.resume ?? '').slice(0, 600) };
    if (niveau(b.haut)) out[id].haut = b.haut;
    if (b.altitude > 0 && b.altitude < 5000) out[id].altitude = +b.altitude;
    if (niveau(b.suite?.risque) && /^\d{4}-\d\d-\d\d$/.test(b.suite.jour))
      out[id].suite = { jour: b.suite.jour, risque: b.suite.risque };
  }
  return out;
}

/**
 * @param {Bulletins | null} bulletins
 * @param {number} t instant actuel (ms)
 * @param {string} jour aujourd'hui, AAAA-MM-JJ
 * @returns {Risque[]} dans l'ordre de MASSIFS, sans ceux dont on ne sait rien
 */
export function risquesDuJour(bulletins, t, jour) {
  /** @type {Risque[]} */
  const out = [];
  for (const { id, n } of MASSIFS) {
    const b = bulletins?.[id];
    if (!b || b.emis > t) continue;
    if (b.fin > t) out.push({ n, risque: b.risque, emis: b.emis, bulletin: b });
    else if (b.suite?.jour === jour) out.push({ n, risque: b.suite.risque, emis: b.emis });
  }
  return out;
}

/** « 3 sur 5, marqué, au-dessus de 2 200 m ; 2, limité, plus bas » @type {(r: Risque) => string} */
export function direRisque({ risque, bulletin: b }) {
  if (b?.haut && b.haut !== b.bas && b.altitude)
    return `${b.haut} sur 5, ${NIVEAUX[b.haut]}, au-dessus de ${b.altitude} m ; ${b.bas}, ${NIVEAUX[b.bas]}, plus bas`;
  return `${risque} sur 5, ${NIVEAUX[risque]}`;
}
