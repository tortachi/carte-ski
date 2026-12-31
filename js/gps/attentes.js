// @ts-check
/*
 * Files d'attente relevées dans les traces de ce téléphone (calcul : js/logique/affluence.js). Relues une fois, puis à la
 * fin de chaque enregistrement. Rien n'est envoyé.
 */
import { ecouter } from '../base/evenements.js';
import { html } from '../base/outils.js';
import { REMONTEES } from '../etat.js';
import { attentesDeLaTrace, attentesParHeure } from '../logique/affluence.js';
import { lireTrace } from './trace-stockage.js';
import { joursAvecTrace } from './traces.js';
const JOURS = 20;
/** @type {import('../logique/affluence.js').Attente[] | null} */
let gardees = null;
/** @type {() => import('../logique/affluence.js').Attente[]} */
export const lireAttentes = () =>
  (gardees ??= joursAvecTrace()
    .slice(0, JOURS)
    .flatMap(d => attentesDeLaTrace(lireTrace(d), /** @type {any} */ (REMONTEES))));
ecouter('trace-finie', () => (gardees = null));
/** Fiche d'une remontée : ce que l'on y a attendu, heure par heure ; vide sans trace. @type {(n: string) => any} */
export function attentesFiche(n) {
  const l = attentesParHeure(lireAttentes(), n);
  if (!l.length) return '';
  return html`<p class="small">
    Votre attente ici, d’après vos traces :
    ${l.map(a => `${a.min < 1 ? 'aucune' : `${a.min} min`} vers ${a.heure} h`).join(', ')}.
  </p>`;
}
