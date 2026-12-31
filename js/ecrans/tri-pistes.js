// @ts-check
/*
 * Écran Chercher : pistes retenues (pas faites, faites, favorites, bien notées) et tri par distance.
 */
import { avertir } from '../base/outils.js';
import { avisPiste } from '../donnees/notes-pistes.js';
import { DERNIERE_POSITION, faites, favoris, MA_POSITION } from '../etat.js';
/** @typedef {import('../etat.js').Element} Element */
/** @type {(p: Element, choix: string) => boolean} */
export function pisteRetenue(p, choix) {
  if (choix === 'afaire') return !faites.has(p.id);
  if (choix === 'faites') return faites.has(p.id);
  if (choix === 'fav') return favoris.has(p.id);
  return choix !== 'top' || avisPiste(p.id).e >= 4;
}
/** Du départ de piste le plus proche au plus loin, à vol d'oiseau. @type {() => (a: Element, b: Element) => number} */
export function parDistance() {
  const P = MA_POSITION || DERNIERE_POSITION;
  if (!P) {
    avertir('Position inconnue : allumez le GPS sur la carte pour trier par distance');
    return () => 0;
  }
  const d = (/** @type {Element} */ p) => Math.hypot(p.s[0][0] - P.x, p.s[0][1] - P.y);
  return (a, b) => d(a) - d(b);
}
