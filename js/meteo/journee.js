/*
 * « Ma journée sur mesure » : liste des pistes à faire, déjeuner, et ses boutons.
 */
import { CN } from '../base/constantes.js';
import { signaler } from '../base/evenements.js';
import { $, html, raw, toast } from '../base/outils.js';
import { save } from '../base/stockage.js';
import { ASP } from '../carte/relief.js';
import { byId, DAY, PI, PO } from '../etat.js';
import { fillPlaces } from '../trajet/lieux.js';
import { daySave, optimizeDay } from './journee-calcul.js';
import { bestAt } from './soleil-neige.js';
/* ================= Journée optimisée ================= */
export function dayToggle(id) {
  const i = DAY.list.indexOf(id);
  if (i >= 0) DAY.list.splice(i, 1);
  else {
    if (DAY.list.length >= 14) {
      toast('14 pistes maximum');
      return;
    }
    DAY.list.push(id);
  }
  save('tvi3.day', DAY);
  renderDayList();
  signaler('aujourdhui');
  toast(i >= 0 ? 'Retirée de ma journée' : 'Ajoutée à ma journée');
}
export function renderDayList() {
  const L = DAY.list.map(id => byId[id]).filter(Boolean);
  $('#dCount').textContent = L.length ? `(${L.length})` : '';
  $('#dList').innerHTML = L.length
    ? L.map(
        p =>
          html`<div class="item">
            <button type="button" class="nm" data-act="show" data-id="${p.id}">
              <b><span class="k-${p.c} dot"></span>${p.n}</b
              ><small>${CN[p.c]} · ${p.dz} m D- · ${ASP(p.asp)}</small></button
            ><button class="tg" aria-label="Retirer" data-act="dayrm" data-id="${p.id}">✕</button>
          </div>`
      )
    : raw(
        '<p class="small">Ajoutez des pistes ci-dessous, depuis la fiche d\'une piste (« + Ma journée ») ou avec « Suggérer ».</p>'
      );
}
export function renderDay() {
  fillPlaces();
  $('#dFrom').value = DAY.from;
  if (!$('#dFrom').value) $('#dFrom').value = 'home:';
  $('#dDep').value = DAY.dep;
  $('#dAdd').innerHTML = html`${raw('<option value="">Ajouter une piste…</option>')}${['n', 'r', 'b', 'f', 'v'].map(
    c =>
      html`<optgroup label="${CN[c]}${c === 'f' ? '' : 's'}">
        ${PI.filter(p => p.n && p.c === c && p.L > 300)
          .sort((a, b) => a.n.localeCompare(b.n, 'fr'))
          .map(p => html`<option value="${p.id}">${p.n} · ${p.dz} m D-</option>`)}
      </optgroup>`
  )}`;
  const rest = PO.filter(o => o.t === 'resto' && o.n && (!o.vil || o.cur)).sort((a, b) => a.n.localeCompare(b.n, 'fr'));
  $('#dLunch').innerHTML =
    html`${raw('<option value="">Pas de pause déjeuner</option>')}${rest.map(o => html`<option value="${o.id}">${o.n}</option>`)}`;
  $('#dLunch').value = DAY.lunch;
  $('#dLunchT').value = DAY.lt;
  $('#dLunchD').value = String(DAY.ld);
  $('#dSnow').checked = DAY.snow;
  renderDayList();
}
['#dFrom', '#dDep', '#dLunch', '#dLunchT', '#dLunchD', '#dSnow'].forEach(s => $(s).addEventListener('change', daySave));
$('#dAddB').onclick = () => {
  const v = $('#dAdd').value;
  if (v && !DAY.list.includes(v)) dayToggle(v);
};
$('#dClear').onclick = () => {
  DAY.list = [];
  save('tvi3.day', DAY);
  renderDayList();
};
$('#dSugg').onclick = () => {
  const used = new Set(DAY.list);
  [570, 630, 690, 840, 900, 960].forEach(m => {
    const b = bestAt(m, 1, used)[0];
    if (b) {
      used.add(b.p.id);
      DAY.list.push(b.p.id);
    }
  });
  DAY.list = [...new Set(DAY.list)].slice(0, 14);
  save('tvi3.day', DAY);
  renderDayList();
  toast('Pistes suggérées ajoutées');
};
$('#dGo').onclick = optimizeDay;
// Meilleur ordre des pistes (et place du déjeuner) : toutes les permutations jusqu'à 7 pistes, sinon
// plus proche voisin amélioré par 2-opt. Rend la liste des index de T, avec 'L' pour le déjeuner.
