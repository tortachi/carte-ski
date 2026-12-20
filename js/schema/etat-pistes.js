// @ts-check
/*
 * Bouton « État des pistes » du plan schématique : à l'heure choisie, les pistes sans remontée ouverte pour y
 * accéder sont grisées en pointillé. Calcul dans js/logique/etat-pistes.js ; heures de la saison dans
 * js/base/saison.js (estimation, pas l'état en direct).
 */
import { FERMETURES, OUVERTURE } from '../base/constantes.js';
import { SAISON } from '../base/saison.js';
import { $, enMinutes } from '../base/outils.js';
import { minutesMaintenant } from '../base/temps.js';
import { PISTES, REMONTEES } from '../etat.js';
import { pistesSupposees } from '../logique/etat-pistes.js';
import { reseau } from '../trajet/calcul.js';

const bouton = $('#bEtat'),
  heure = /** @type {HTMLInputElement} */ ($('#hEtat')),
  vue = $('#vsch');
const FERMETURE_PAR_DEFAUT = enMinutes(SAISON.fermeture);
const hhmm = m => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

/** Affiche ou masque les pistes supposées fermées pour l'heure du champ. */
async function appliquer() {
  const G = await reseau().catch(() => null);
  const minutes = enMinutes(heure.value || hhmm(minutesMaintenant()));
  const ouvertes = G
    ? pistesSupposees(
        G,
        REMONTEES.map(r => r.id),
        minutes,
        { ouverture: OUVERTURE, fermeture: FERMETURE_PAR_DEFAUT, fermetures: FERMETURES }
      )
    : null;
  const index = new Map(PISTES.map((p, i) => [p.id, i]));
  document.querySelectorAll('#vsch .sp[data-id]').forEach(g => {
    const i = index.get(/** @type {string} */ (g.getAttribute('data-id')));
    g.classList.toggle('ferme-sup', !!ouvertes && i !== undefined && !ouvertes.has(i));
  });
}

bouton.onclick = () => {
  const on = bouton.getAttribute('aria-pressed') !== 'true';
  bouton.setAttribute('aria-pressed', String(on));
  vue.classList.toggle('etat-sup', on);
  $('#etatHeure').hidden = !on;
  if (on && !heure.value) heure.value = hhmm(minutesMaintenant());
  if (on) appliquer();
};
heure.onchange = () => appliquer();

/** Rappelé à chaque dessin du plan : les pistes viennent d'être recréées. */
export function appliquerEtatPistes() {
  if (bouton.getAttribute('aria-pressed') === 'true') appliquer();
}
