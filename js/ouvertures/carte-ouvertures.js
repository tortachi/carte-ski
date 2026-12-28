// @ts-check
/*
 * Ouvertures des remontées sur la carte 2D et le plan schématique : une remontée fermée reste à sa place
 * (repère) mais en pointillés gris, avec ⛔ au milieu et « ⛔ » après son nom ; une remontée exposée au vent,
 * les jours de risque, porte 💨 à sa gare du haut. Jamais la couleur seule (lunettes teintées, daltonisme).
 * Calque « Remontées fermées » : décoché, elles disparaissent (classe hide-lfx, js/carte/calques.js).
 */
import { ecouter } from '../base/evenements.js';
import { $, calqueCarte, html } from '../base/outils.js';
import { ajusterIcones } from '../carte/deplacement.js';
import { REMONTEES } from '../etat.js';
import { etatRemontee, risqueVentDuJour } from './etat-ouvertures.js';
import { estExposee, estFermee } from './interface.js';

export function decorerCarte() {
  const gL = $('#gL');
  if (!gL) return; // carte pas encore dessinée
  const vent = risqueVentDuJour().niveau > 0,
    icones = [];
  for (const l of REMONTEES) {
    if (l.hide) continue;
    const r = etatRemontee(l.id),
      ferme = estFermee(l.id),
      douteux = !!r && (r.e === '?' || r.e === 'r');
    const g = gL.querySelector(`.lift[data-id="${CSS.escape(l.id)}"]`);
    if (g) {
      g.classList.toggle('ferme', ferme);
      g.classList.toggle('douteux', douteux && !ferme);
    }
    // étiquette : nom d'origine gardé dans data-nom, « ⛔ » ajouté quand elle est fermée
    const t = calqueCarte.querySelector(`text[data-for="${CSS.escape(l.id)}"]`);
    if (t) {
      if (t.dataset.nom === undefined) t.dataset.nom = t.textContent;
      t.textContent = t.dataset.nom + (ferme ? ' ⛔' : '');
      t.classList.toggle('ferme', ferme);
    }
    const [x1, y1, x2, y2] = l.s;
    if (ferme)
      icones.push(
        html`<g class="oic ofx" transform="translate(${(x1 + x2) / 2} ${(y1 + y2) / 2})"
          ><g class="ic"><circle r="11" class="oic-f" /><text text-anchor="middle" y="4">⛔</text></g></g
        >`
      );
    else if (vent && estExposee(l))
      icones.push(
        html`<g class="oic" transform="translate(${x2} ${y2})"
          ><g class="ic"><circle r="11" class="oic-v" /><text text-anchor="middle" y="4">💨</text></g></g
        >`
      );
  }
  let g = $('#gOuvIc');
  if (!g) {
    g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    g.id = 'gOuvIc';
    gL.after(g);
  }
  g.innerHTML = html`${icones}`;
  ajusterIcones();
  decorerPlan();
}
// Plan schématique (js/schema/) : mêmes classes sur ses remontées, s'il a déjà été dessiné
function decorerPlan() {
  document.querySelectorAll('#vsch .sl[data-id]').forEach(g => {
    const id = g.getAttribute('data-id');
    g.classList.toggle('ferme', estFermee(id));
  });
}
ecouter('ouvertures', decorerCarte);
ecouter('schema', decorerPlan);
