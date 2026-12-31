// @ts-check
/*
 * Marge de chaque remontée d'un trajet : minutes entre le moment où l'on embarque et sa fermeture.
 * Pur calcul, testé dans tests/marges.test.mjs.
 */
import { cle } from '../base/outils.js';
import { REMONTEES_LIAISON } from '../base/constantes.js';
import { attenteRemontee, heureFermeture } from './itineraire.js';
/**
 * i : rang de la remontée ; noeud : sa gare de départ ; arrive : heure où l'on y arrive ; ferme : fermeture (minutes) ;
 * reste : minutes de marge, attente comprise ; liaison : relie Val d'Isère et Tignes.
 * @typedef {{ i: number, noeud: number, arrive: number, ferme: number, reste: number, liaison: boolean }} Marge
 */
export const COURTE = 15; // minutes : en dessous, une chute ou une file suffit à la rater
/**
 * @param {import('./reseau.js').Reseau} G
 * @param {import('./itineraire.js').Trajet} R
 * @param {import('./itineraire.js').Donnees} donnees
 * @returns {Marge[]}
 */
export function margesRemontees(G, R, { remontees, reglages, ouv }) {
  /** @type {Marge[]} */
  const marges = [];
  let avant = -1;
  for (const j of R.path) {
    const i = G.ty[j] === 1 || G.ty[j] === 3 ? G.rf[j] : -1;
    // une remontée en plusieurs tronçons ne compte qu'une fois
    if (i >= 0 && i !== avant) {
      const l = remontees[i],
        arrive = R.dep + R.dist[G.fr[j]] / 60,
        ferme = heureFermeture(l, reglages, ouv ? ouv.fin[i] : -1, reglages.mode);
      marges.push({
        i,
        noeud: G.fr[j],
        arrive,
        ferme,
        reste: Math.floor(ferme - arrive - attenteRemontee(l, reglages.wait * 60) / 60),
        liaison: REMONTEES_LIAISON.has(cle(l.n))
      });
    }
    avant = i;
  }
  return marges;
}
/** La plus courte, celle qui décide si l'on passe ; null sans remontée. @type {(m: Marge[]) => Marge | null} */
export const plusCourte = m =>
  m.reduce((a, b) => (!a || b.reste < a.reste ? b : a), /** @type {Marge | null} */ (null));
