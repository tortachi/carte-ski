// @ts-check
/*
 * Calcul pur du dernier départ possible.
 * plusCourtChemin fournit les horaires dynamiques ; ce module cherche la dernière minute réalisable.
 */
import { plusCourtChemin } from './itineraire.js';

/**
 * @param {import('./reseau.js').Reseau} G
 * @param {import('./itineraire.js').Donnees} donnees
 * @param {number[]} src
 * @param {number[]} dst
 * @param {number} lvl
 * @param {number} ouverture
 * @param {number} borne
 * @returns {{ ski: number|null, skiSansSecurite: number|null, bus: number|null, free: boolean, duree: number|null }}
 */
export function dernierDepartPur(G, donnees, src, dst, lvl, ouverture, borne) {
  /** @param {{noTrain?: boolean,noBus?: boolean}} opt */
  const trouver = opt => {
    if (!plusCourtChemin(G, donnees, src, dst, ouverture, lvl, opt)) return null;
    if (plusCourtChemin(G, donnees, src, dst, borne, lvl, opt)) return borne;
    let lo = ouverture,
      hi = borne;
    while (hi - lo > 2) {
      const mid = (lo + hi) >> 1;
      if (plusCourtChemin(G, donnees, src, dst, mid, lvl, opt)) lo = mid;
      else hi = mid;
    }
    return lo;
  };
  const ski = trouver({ noTrain: true });
  const bus = trouver({ noBus: false });
  const free = ski === borne;
  const trajet = ski !== null ? plusCourtChemin(G, donnees, src, dst, ski, lvl, { noTrain: true }) : null;
  return {
    ski: ski !== null && !free ? Math.max(0, ski - 5) : null,
    skiSansSecurite: ski,
    bus: bus !== null && bus !== borne && !free ? Math.max(0, bus - 5) : null,
    free,
    duree: trajet ? trajet.t : null
  };
}
