// @ts-check
/*
 * Jours du carnet regroupés en séjours : plus de quatre jours sans ski séparent deux séjours. Pur calcul.
 */
const COUPURE = 4;
/** Du plus récent au plus ancien. @type {(jours: string[]) => string[][]} */
export function regrouperSejours(jours) {
  /** @type {string[][]} */
  const out = [];
  for (const j of [...jours].sort()) {
    const d = out[out.length - 1],
      ecart = d ? (Date.parse(j) - Date.parse(d[d.length - 1])) / 864e5 : Infinity;
    if (ecart > COUPURE + 1) out.push([j]);
    else d.push(j);
  }
  return out.reverse();
}
