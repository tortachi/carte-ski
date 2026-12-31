// @ts-check
/*
 * Trace d'un jour coloriée selon la vitesse, sur la carte.
 */
import { $, avertir, html } from '../base/outils.js';
import { cheminSvg } from '../carte/geometrie.js';
import { morceauxVitesse } from '../logique/vitesse.js';
import { lireTrace } from './trace-stockage.js';
import { montrerTrace } from './traces.js';
export function initialiserVitesse() {
  document.addEventListener('click', e => {
    const b = /** @type {any} */ (e.target).closest?.('[data-vitesse]');
    if (!b) return;
    const d = b.dataset.vitesse,
      m = morceauxVitesse(lireTrace(d));
    if (!m.length) return void avertir('Trace trop courte');
    montrerTrace(d);
    const g = $('#gTrk');
    delete g.dataset.jour; // la prochaine trace montrée se redessine en entier
    g.innerHTML = html`${m.map(x => html`<path class="trk vt${x.c}" d="${cheminSvg([x.s])}" />`)}`;
    avertir('Vert : moins de 20 km/h. Bleu : 20 à 40. Orange : 40 à 60. Rouge : plus de 60.', true);
  });
}
