// @ts-check
/*
 * Avis sur une piste : une à cinq étoiles et une note libre, écrits dans sa fiche. Gardés sur ce téléphone
 * (tvi3.notesPistes, clé = id de la piste) et dans la sauvegarde.
 */
import { signaler } from '../base/evenements.js';
import { avertir, html, objet } from '../base/outils.js';
import { ecrire, lire } from '../base/stockage.js';
const CLE = 'tvi3.notesPistes',
  LIMITE = 300;
/** e : étoiles, 0 sans avis ; t : texte @typedef {{ e: number, t: string }} Avis */
/** @type {(id: string) => Avis} */
export function avisPiste(id) {
  const a = objet(objet(lire(CLE, {}))[id]);
  return { e: [1, 2, 3, 4, 5].includes(a.e) ? a.e : 0, t: typeof a.t === 'string' ? a.t : '' };
}
/** @type {(id: string, a: Avis) => boolean} */
function garder(id, a) {
  const tous = objet(lire(CLE, {}));
  if (a.e || a.t) tous[id] = a;
  else delete tous[id];
  return ecrire(CLE, tous);
}
/** @type {(id: string) => string} */
export function blocAvisPiste(id) {
  const a = avisPiste(id);
  return html`<details class="more" id="avisPiste">
    <summary>Mon avis${a.e ? ' : ' + '★'.repeat(a.e) : ''}${a.t ? ' · note' : ''}</summary>
    <div class="etoiles" role="group" aria-label="Nombre d'étoiles">
      ${[1, 2, 3, 4, 5].map(
        n =>
          html`<button
            type="button"
            data-etoile="${n}"
            data-piste="${id}"
            aria-pressed="${a.e === n}"
            aria-label="${n} étoile${n > 1 ? 's' : ''}"
          >
            ${n <= a.e ? '★' : '☆'}
          </button>`
      )}
    </div>
    <label class="note-resto" for="notePiste">Ma note</label>
    <textarea id="notePiste" data-avis="${id}" rows="2" maxlength="${LIMITE}" placeholder="Bosses le soir, belle vue…">
${a.t}</textarea>
  </details>`;
}
export function initialiserNotesPistes() {
  document.addEventListener('click', e => {
    const b = /** @type {any} */ (e.target).closest?.('[data-etoile]');
    if (!b) return;
    const id = b.dataset.piste,
      a = avisPiste(id),
      n = +b.dataset.etoile;
    if (!garder(id, { ...a, e: a.e === n ? 0 : n })) return; // un second appui retire l'avis
    signaler('fiche', id);
    /** @type {any} */ (document.getElementById('avisPiste')).open = true;
    /** @type {any} */ (document.querySelector(`[data-etoile="${n}"]`)).focus({ preventScroll: true });
    signaler('liste');
  });
  document.addEventListener('change', e => {
    const c = /** @type {any} */ (e.target);
    if (!c?.dataset?.avis) return;
    const ok = garder(c.dataset.avis, { ...avisPiste(c.dataset.avis), t: c.value.trim().slice(0, LIMITE) });
    if (ok) avertir('Note enregistrée');
  });
}
