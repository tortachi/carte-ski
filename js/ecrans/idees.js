/*
 * Idées de journées (itinéraires tout faits).
 */
import { NOM_COULEUR } from '../base/constantes.js';
import { ecouter } from '../base/evenements.js';
import { $, avertir, carteSvg, cle, faireDefilerVers, html } from '../base/outils.js';
import { IDEES } from '../base/plan-officiel.js';
import { ecrire } from '../base/stockage.js';
import { desencombrer } from '../carte/dessin.js';
import { changerPANNEAU, faites, GRAND_ECRAN, IDEE_DU_JOUR, JOURNEE, PISTES, VUE_3D } from '../etat.js';
import { optimiserJournee } from '../meteo/journee-calcul.js';
import { afficherJournee } from '../meteo/journee.js';
import { calculerTrajet } from '../trajet/resultat.js';
import { changerTRAJET, changerVUE_TRAJET } from '../trajet/trace.js';
/* ================= Idées de journées ================= */
export const pistesIdee = t =>
  t.p
    // une piste notée noire peut être devenue naturide (noire non damée) avec le plan officiel
    .map(
      ([n, c]) =>
        PISTES.filter(p => p.n && cle(p.n) === cle(n) && (p.c === c || (c === 'n' && p.nat))).sort(
          (a, b) => b.pL - a.pL
        )[0]
    )
    .filter(Boolean);
export function afficherIdees() {
  if (!$('#itList')) return; // Séjour sans « Ma journée »
  $('#itList').innerHTML = html`${IDEES.filter(t => t.id !== IDEE_DU_JOUR).map(t => {
    const L = pistesIdee(t);
    return html`<div class="card">
      <h3><span class="lvl ${t.lvl}">${t.lvl === 'r' ? 'Rouge' : 'Noir'}</span>${t.n}</h3>
      <p>${t.d}</p>
      <ul class="itp">
        ${L.map(
          p =>
            html`<li>
              <span class="k-${p.c} dot"></span
              ><a class="inh" href="#" data-act="show" data-id="${p.id}"><b>${p.n}</b></a>
              <small>${NOM_COULEUR[p.c]} · ${p.dz} m D-</small> ${faites.has(p.id) ? '✓' : ''}
            </li>`
        )}
      </ul>
      <button class="btn ghost w100" data-act="it" data-id="${t.id}">Calculer cette journée</button>
    </div>`;
  })}`;
}
export function montrerIdee(id) {
  const t = IDEES.find(x => x.id === id);
  if (!t) return;
  if (GRAND_ECRAN.matches) changerPANNEAU('vToday');
  JOURNEE.list = pistesIdee(t).map(p => p.id);
  ecrire('tvi3.day', JOURNEE);
  modeIdees('J');
  optimiserJournee().then(() => {
    const b = $('#dShow');
    if (b) b.click();
  });
  if ($('#itIdeas')) $('#itIdeas').open = false;
  avertir('Journée chargée dans « Ma journée »');
}
export function modeIdees(m) {
  const d = $(m === 'J' ? '#tdDay' : '#tdItin');
  if (!d) return;
  d.open = true;
  if (m === 'J' && PISTES.length) {
    afficherJournee();
    afficherIdees();
  }
  if (d.closest('.view')?.classList.contains('on')) requestAnimationFrame(() => faireDefilerVers(d));
}
// « Ma journée » ouverte à la main : le planificateur se remplit à ce moment-là
// « calculer le trajet » demandé depuis la carte ou l'alerte de retour : ouvrir la partie Trajet et calculer
ecouter('calculer-trajet', () => {
  modeIdees('A');
  calculerTrajet();
});
// Idées de journées : ouverture de la section et bandeau (posés une fois par initialiserIdees(), appelée par js/main.js)
export function initialiserIdees() {
  $('#tdDay')?.addEventListener('toggle', () => {
    if ($('#tdDay').open && PISTES.length) {
      afficherJournee();
      afficherIdees();
    }
  });
  $('#bannerX').onclick = () => {
    carteSvg.classList.remove('hl');
    $('#banner').classList.remove('on');
    $('#rSteps').classList.remove('on');
    $('#gRoute').innerHTML = '';
    changerTRAJET(null);
    changerVUE_TRAJET(null);
    desencombrer();
    if (VUE_3D) VUE_3D.paint();
  };
}
