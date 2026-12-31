// @ts-check
/*
 * Mot du jour : une phrase par journée du carnet, gardée sur ce téléphone (tvi3.mots, clé = jour).
 */
import { avertir, html, objet } from '../base/outils.js';
import { ecrire, lire } from '../base/stockage.js';
const CLE = 'tvi3.mots',
  LIMITE = 140;
/** @type {(jour: string) => string} */
export function blocMotDuJour(jour) {
  const mot = objet(lire(CLE, {}))[jour];
  return html`<label class="note-resto" for="mot-${jour}">Mot du jour</label>
    <input
      type="text"
      id="mot-${jour}"
      data-mot="${jour}"
      maxlength="${LIMITE}"
      autocomplete="off"
      placeholder="Une phrase pour s'en souvenir"
      value="${typeof mot === 'string' ? mot : ''}"
    />`;
}
export function initialiserMots() {
  document.addEventListener('change', e => {
    const c = /** @type {any} */ (e.target);
    if (!c?.dataset?.mot) return;
    const mots = objet(lire(CLE, {})),
      t = c.value.trim().slice(0, LIMITE);
    if (t) mots[c.dataset.mot] = t;
    else delete mots[c.dataset.mot];
    if (ecrire(CLE, mots)) avertir('Mot du jour enregistré');
  });
}
