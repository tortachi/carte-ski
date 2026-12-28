// @ts-check
/*
 * Fond peint du plan schématique (schema-fond.webp, fabriqué par tools/fond-schema.py) : sa place dans le plan
 * est dans schema-fond.json. Chargé une fois ; sans le fichier, le schéma reste sans fond.
 */

/** @type {Promise<{ cadre: { x: number, y: number, l: number, h: number } } | null> | null} */
let chargement = null;

/**
 * @returns {Promise<{ cadre: { x: number, y: number, l: number, h: number } } | null>}
 */
export function chargerFondSchema() {
  if (!chargement) {
    chargement = fetch('schema-fond.json', { signal: AbortSignal.timeout(30e3) })
      .then(r => (r.ok ? r.json() : null))
      .then(cadre => (cadre ? { cadre } : null))
      .catch(() => /** @type {null} */ (null));
  }
  return chargement;
}
