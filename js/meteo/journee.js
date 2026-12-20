/*
 * « Ma journée sur mesure » : liste des pistes à faire, déjeuner, et ses boutons.
 */
import { NOM_COULEUR, NOM_GROUPE } from '../base/constantes.js';
import { signaler } from '../base/evenements.js';
import { $, avertir, brut, html } from '../base/outils.js';
import { ecrire } from '../base/stockage.js';
import { orientationTexte } from '../carte/relief.js';
import { JOURNEE, parId, PISTES, POINTS } from '../etat.js';
import { remplirLieux } from '../trajet/lieux.js';
import { enregistrerJournee, optimiserJournee } from './journee-calcul.js';
import { meilleuresPistes } from './soleil-neige.js';
/* ================= Journée optimisée ================= */
export function basculerDansJournee(id) {
  const i = JOURNEE.list.indexOf(id);
  if (i >= 0) JOURNEE.list.splice(i, 1);
  else {
    if (JOURNEE.list.length >= 14) {
      avertir('14 pistes maximum');
      return;
    }
    JOURNEE.list.push(id);
  }
  ecrire('tvi3.day', JOURNEE);
  afficherListeJournee();
  signaler('aujourdhui');
  avertir(i >= 0 ? 'Retirée de ma journée' : 'Ajoutée à ma journée');
}
export function afficherListeJournee() {
  if (!$('#dList')) return; // planificateur retiré de Séjour
  const L = JOURNEE.list.map(id => parId[id]).filter(Boolean);
  $('#dCount').textContent = L.length ? `(${L.length})` : '';
  $('#dList').innerHTML = L.length
    ? L.map(
        p =>
          html`<div class="item">
            <button type="button" class="nm" data-act="show" data-id="${p.id}">
              <b><span class="k-${p.c} dot"></span>${p.n}</b
              ><small>${NOM_COULEUR[p.c]} · ${p.dz} m D- · ${orientationTexte(p.asp)}</small></button
            ><button class="tg" aria-label="Retirer" data-act="dayrm" data-id="${p.id}">✕</button>
          </div>`
      )
    : brut(
        '<p class="small">Ajoutez des pistes ci-dessous, depuis la fiche d\'une piste (« + Ma journée ») ou avec « Suggérer ».</p>'
      );
}
export function afficherJournee() {
  if (!$('#dFrom')) return;
  remplirLieux();
  $('#dFrom').value = JOURNEE.from;
  if (!$('#dFrom').value) $('#dFrom').value = 'home:';
  $('#dDep').value = JOURNEE.dep;
  $('#dAdd').innerHTML = html`${brut('<option value="">Ajouter une piste…</option>')}${['n', 'r', 'b', 'f', 'v'].map(
    c =>
      html`<optgroup label="${NOM_GROUPE[c]}">
        ${PISTES.filter(p => p.n && p.c === c && p.L > 300)
          .sort((a, b) => a.n.localeCompare(b.n, 'fr'))
          .map(p => html`<option value="${p.id}">${p.n} · ${p.dz} m D-</option>`)}
      </optgroup>`
  )}`;
  const rest = POINTS.filter(o => o.t === 'resto' && o.n && (!o.vil || o.cur)).sort((a, b) =>
    a.n.localeCompare(b.n, 'fr')
  );
  $('#dLunch').innerHTML =
    html`${brut('<option value="">Pas de pause déjeuner</option>')}${rest.map(o => html`<option value="${o.id}">${o.n}</option>`)}`;
  $('#dLunch').value = JOURNEE.lunch;
  $('#dLunchT').value = JOURNEE.lt;
  $('#dLunchD').value = String(JOURNEE.ld);
  $('#dSnow').checked = JOURNEE.snow;
  afficherListeJournee();
}
// Boutons du planificateur (Séjour) : absents quand la section est retirée
if ($('#dGo')) {
  ['#dFrom', '#dDep', '#dLunch', '#dLunchT', '#dLunchD', '#dSnow'].forEach(s =>
    $(s).addEventListener('change', enregistrerJournee)
  );
  $('#dAddB').onclick = () => {
    const v = $('#dAdd').value;
    if (v && !JOURNEE.list.includes(v)) basculerDansJournee(v);
  };
  $('#dClear').onclick = () => {
    JOURNEE.list = [];
    ecrire('tvi3.day', JOURNEE);
    afficherListeJournee();
  };
  $('#dSugg').onclick = () => {
    const used = new Set(JOURNEE.list);
    [570, 630, 690, 840, 900, 960].forEach(m => {
      const b = meilleuresPistes(m, 1, used)[0];
      if (b) {
        used.add(b.p.id);
        JOURNEE.list.push(b.p.id);
      }
    });
    JOURNEE.list = [...new Set(JOURNEE.list)].slice(0, 14);
    ecrire('tvi3.day', JOURNEE);
    afficherListeJournee();
    avertir('Pistes suggérées ajoutées');
  };
  $('#dGo').onclick = optimiserJournee;
}
// Meilleur ordre des pistes (et place du déjeuner) : toutes les permutations jusqu'à 7 pistes, sinon
// plus proche voisin amélioré par 2-opt. Rend la liste des index de T, avec 'L' pour le déjeuner.
