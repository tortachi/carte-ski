// @ts-check
/*
 * Notes personnelles sur les restaurants (« terrasse au soleil », « bon vin blanc »…), écrites dans la fiche.
 * Gardées sur ce téléphone, dans tvi3.notesRestos (une note par élément, clé = id), et incluses dans la
 * sauvegarde comme les autres données tvi3.*.
 */
import { avertir, html, objet } from '../base/outils.js';
import { ecrire, lire } from '../base/stockage.js';
import { ANCIENNES } from '../etat.js';

const LIMITE = 500; // caractères par note

/** @returns {Record<string, string>} */
const lireNotesRestos = () => {
  /** @type {Record<string, string>} */
  const out = {};
  for (const [id, t] of Object.entries(objet(lire('tvi3.notesRestos', {})))) {
    if (typeof t !== 'string') continue;
    const k = ANCIENNES[id] || id; // restaurant remplacé : sa note suit, à la suite de celle du nouveau
    out[k] = out[k] ? out[k] + '\n' + t : t;
  }
  return out;
};

/** @param {string} id */
const noteResto = id => lireNotesRestos()[id] || '';

/**
 * Enregistre la note d'un restaurant ; une note vide la supprime.
 * @param {string} id
 * @param {string} texte
 * @returns {boolean} false si la mémoire est pleine
 */
function enregistrerNoteResto(id, texte) {
  const notes = lireNotesRestos();
  const t = texte.trim().slice(0, LIMITE);
  if (t) notes[id] = t;
  else delete notes[id];
  return ecrire('tvi3.notesRestos', notes);
}

/**
 * Zone de saisie de la fiche d'un restaurant. L'enregistrement se fait quand on quitte la zone (change).
 * @param {string} id
 */
export const blocNoteResto = id =>
  html`<label class="note-resto" for="noteResto">Mes notes</label>
    <textarea
      id="noteResto"
      data-note="${id}"
      rows="3"
      maxlength="${LIMITE}"
      placeholder="Votre avis, une adresse, un plat…"
    >
${noteResto(id)}</textarea>`;

// quitter la zone enregistre la note ; le texte vide efface la note
document.addEventListener('change', e => {
  const cible = /** @type {any} */ (e.target);
  if (!cible || !cible.dataset || cible.dataset.note === undefined) return;
  if (enregistrerNoteResto(cible.dataset.note, cible.value)) avertir('Note enregistrée');
  else avertir('Mémoire du téléphone pleine : note non enregistrée', true);
});
