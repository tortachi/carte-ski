/*
 * Fond du plan schématique : eau, routes, forêts, neige et glacier, lus sur le fond IGN (schema-fond.json,
 * fabriqué par tools/fond-schema.py). Chargé une fois ; sans le fichier, le schéma reste sans fond.
 */

/** @type {Promise<any> | null} */
let chargement = null;

/**
 * Grille du fond : { nx, ny, rangees } où chaque rangée est une suite de triplets [classe, départ, longueur].
 * @returns {Promise<{ nx: number, ny: number, rangees: (string | number)[][] } | null>}
 */
export function chargerFondSchema() {
  if (!chargement) {
    chargement = fetch('schema-fond.json', { signal: AbortSignal.timeout(30e3) })
      .then(r => (r.ok ? r.json() : null))
      .catch(() => null);
  }
  return chargement;
}
