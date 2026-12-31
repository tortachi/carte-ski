// @ts-check
/*
 * Détail d'une journée du carnet : descentes, remontées prises, temps à skis, assis et à l'arrêt (calcul :
 * js/logique/bilan-journee.js). Gardé en mémoire : le carnet se redessine à chaque piste cochée.
 */
import { dureeTexte, html } from '../base/outils.js';
import { altitudeEn, ALTITUDES } from '../carte/relief.js';
import { REMONTEES } from '../etat.js';
import { raconterJournee } from '../logique/bilan-journee.js';
import { lireTrace } from './trace-stockage.js';
/** Par jour, avec le nombre de points déjà racontés. @type {Map<string, { points: number, b: import('../logique/bilan-journee.js').BilanJournee }>} */
const connus = new Map();

/** null : trace trop courte, ou relief pas encore chargé. @type {(d: string) => import('../logique/bilan-journee.js').BilanJournee | null} */
export function bilanDe(d) {
  const points = lireTrace(d);
  if (!ALTITUDES || points.length < 10) return null;
  const connu = connus.get(d);
  if (connu?.points === points.length) return connu.b;
  const b = raconterJournee(points, /** @type {any} */ (REMONTEES), altitudeEn);
  connus.set(d, { points: points.length, b });
  return b;
}
const pluriel = (/** @type {number} */ n, /** @type {string} */ mot) => `${n} ${mot}${n > 1 ? 's' : ''}`;

/** Détail d'un jour du carnet ; vide sans trace. @param {string} d */
export function detailJournee(d) {
  const b = bilanDe(d);
  if (!b || (!b.descentes && !b.remontees.length)) return '';
  /** @type {Map<string, number>} */
  const fois = new Map();
  b.remontees.forEach(n => fois.set(n, (fois.get(n) || 0) + 1));
  const temps = [
    ['À skis', b.ski],
    ['Dans les remontées', b.assis],
    ['À l’arrêt', b.arret],
    ['Sans GPS', b.perdu]
  ].filter(([, s]) => Number(s) >= 60);
  return html`<details class="more">
    <summary>${pluriel(b.descentes, 'descente')}, ${pluriel(b.remontees.length, 'remontée')}</summary>
    <ul class="small temps-jour">
      ${temps.map(([nom, s]) => html`<li><span>${nom}</span><b>${dureeTexte(Number(s))}</b></li>`)}
    </ul>
    ${fois.size ? html`<p class="small">${[...fois].map(([n, k]) => (k > 1 ? `${n} ×${k}` : n)).join(', ')}</p>` : ''}
    <p class="small">
      D’après le GPS, à quelques minutes près. « À l’arrêt » compte les files, les pauses et le repas.
    </p>
  </details>`;
}
