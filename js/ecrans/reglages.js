/*
 * Écran « Séjour » : réglages (maison, rythme, attente, heures limites, dates), « Tout effacer ».
 */
import { CN, PT } from '../base/constantes.js';
import { ecouter, signaler } from '../base/evenements.js';
import { $, barW, html, isDay, isHM, pick, raw, toast } from '../base/outils.js';
import { VILLAGES } from '../base/plan-officiel.js';
import { cles, save, supprimer } from '../base/stockage.js';
import { done, fav, findItem, mine, PI, setStay, ST, STAY } from '../etat.js';
import { setREC, trkForget } from '../gps/suivi.js';
import { renderPlan } from '../ski/planning.js';
import { fillPlaces } from '../trajet/lieux.js';
import { renderCarnet } from './carnet.js';
/* ================= Mon séjour ================= */
export function renderMe() {
  // les chiffres du séjour (#stats) sont calculés avec le carnet, jour par jour : renderCarnet (js/ecrans/carnet.js)
  if ($('#vMe').classList.contains('on')) renderCarnet();
  $('#bars').innerHTML = html`${['n', 'r', 'b', 'f'].map(c => {
    const all = PI.filter(p => p.c === c && p.n),
      t = all.length,
      d = all.filter(p => done.has(p.id)).length;
    return html`<div class="bar">
      <span class="lab">${c === 'f' ? 'Naturide' : CN[c] + 's'}</span
      ><span class="t"><i class="k-${c}" data-w="${t ? (d / t) * 100 : 0}"></i></span><span class="num">${d}/${t}</span>
    </div>`;
  })}`;
  barW($('#bars'));
  const fv = [...fav].map(findItem).filter(Boolean);
  $('#favs').innerHTML = fv.length
    ? fv.map(
        x =>
          html`<div class="item">
            <button type="button" class="nm" data-act="show" data-id="${x.id}">
              <b>${x.n || 'Sans nom'}</b
              ><small>${x.k === 'p' ? CN[x.c] : x.k === 'l' ? x.t : (PT[x.t] || PT.vue)[2]}</small></button
            ><button class="tg f" aria-pressed="true" aria-label="Retirer" data-act="fav" data-id="${x.id}">★</button>
          </div>`
      )
    : raw('<p class="lead">Touchez ☆ sur une piste, une remontée ou un resto.</p>');
  $('#mypts').innerHTML = mine.length
    ? mine.map(
        x =>
          html`<div class="item">
            <button type="button" class="nm" data-act="show" data-id="${x.id}">
              <b>${x.n}</b><small>${(PT[x.t] || PT.vue)[2]} · ${x.ts || ''}</small></button
            ><button class="tg" aria-label="Supprimer" data-act="del" data-id="${x.id}">✕</button>
          </div>`
      )
    : raw(
        '<p class="lead">Sur la carte, touchez « + Mon point » puis l\'endroit voulu : coin pique-nique, belle vue, lieu de rendez-vous…</p>'
      );
  $('#sHome').innerHTML = html`${VILLAGES.map(v => html`<option value="${v[0]}">${v[1]}</option>`)}`;
  $('#sHome').value = ST.home;
  document.querySelectorAll('#sPace button').forEach(b => b.setAttribute('aria-pressed', +b.dataset.p === ST.pace));
  $('#sWait').value = String(ST.wait);
  $('#sLink').value = ST.link;
  $('#sClose').value = ST.close;
  $('#sFrom').value = STAY.from;
  $('#sTo').value = STAY.to;
}
const setSave = () => {
  save('tvi3.set', ST);
  fillPlaces();
  signaler('heure-limite');
};
$('#sHome').onchange = e => {
  ST.home = e.target.value;
  setSave();
};
$('#sWait').onchange = e => {
  ST.wait = pick(+e.target.value, [1, 3, 6, 10], 6);
  setSave();
};
$('#sLink').onchange = e => {
  if (isHM(e.target.value)) {
    ST.link = e.target.value;
    setSave();
  } else e.target.value = ST.link;
};
$('#sClose').onchange = e => {
  if (isHM(e.target.value)) {
    ST.close = e.target.value;
    setSave();
  } else e.target.value = ST.close;
};
// Dates du séjour : le dernier jour ne peut pas précéder le premier
const stayInput = () => {
  const a = $('#sFrom').value,
    b = $('#sTo').value;
  if (!isDay(a) || !isDay(b) || b < a) {
    $('#sFrom').value = STAY.from;
    $('#sTo').value = STAY.to;
    toast('Le dernier jour doit suivre le premier');
    return;
  }
  ST.from = a;
  ST.to = b;
  setStay();
  save('tvi3.set', ST);
  renderMe();
  renderPlan();
};
$('#sFrom').onchange = stayInput;
$('#sTo').onchange = stayInput;
$('#sPace').onclick = e => {
  const b = e.target.closest('[data-p]');
  if (!b) return;
  ST.pace = +b.dataset.p;
  setSave();
  renderMe();
};
$('#reset').onclick = () => $('#dlgReset').classList.add('on');
$('#rCancel').onclick = () => $('#dlgReset').classList.remove('on');
// Tout effacer : toutes les données du séjour (aussi les anciennes clés tvi2.*, sinon la migration
// les ferait réapparaître), mais pas les réglages ni l'affichage
const RESET_KEEP = new Set([
  'tvi3.set',
  'tvi3.filt',
  'tvi3.bg',
  'tvi3.instOk',
  'tvi3.maisonSaison',
  'tvi3.tip3d',
  'tvi3.wx',
  'tvi3.err'
]);
function resetKeys() {
  const ks = [];
  for (const k2 of cles()) if (k2.startsWith('tvi2.') || (k2.startsWith('tvi3.') && !RESET_KEEP.has(k2))) ks.push(k2);
  return ks;
}
$('#fReset').addEventListener('submit', e => {
  e.preventDefault();
  // la trace GPS gardée en mémoire ne doit pas être réécrite juste avant le rechargement
  setREC(false);
  trkForget();
  resetKeys().forEach(supprimer);
  $('#dlgReset').classList.remove('on');
  toast('Données effacées, rechargement…');
  setTimeout(() => location.reload(), 600);
});
// <main> ne défile jamais (seuls les panneaux défilent) : un défilement forcé par le navigateur
// (lien d'ancre, champ qui prend le focus…) laisserait dépasser la fiche du bas et décalerait la carte
$('main').addEventListener('scroll', e => {
  if (e.target === e.currentTarget && (e.target.scrollTop || e.target.scrollLeft))
    e.target.scrollTop = e.target.scrollLeft = 0;
});
ecouter('mes-points', renderMe);
ecouter('sejour', renderMe);
