/*
 * Rendez-vous à deux : lieu et heure, lien à partager.
 */
import { depDefault, PRJ } from '../base/constantes.js';
import { signaler } from '../base/evenements.js';
import { $, cut, dur, fmt, GEO, html, isDay, isHM, raw, toast, toMin } from '../base/outils.js';
import { load, save } from '../base/stockage.js';
import { nowMin, todayStr, tomorrowStr } from '../base/temps.js';
import { focusOn } from '../carte/deplacement.js';
import { centerOf } from '../carte/geometrie.js';
import { fermerFiche, ouvrirFiche } from '../carte/panneau.js';
import { unPRJ } from '../carte/relief.js';
import { itMode } from '../ecrans/idees.js';
import { go } from '../ecrans/navigation.js';
import { findItem, ME, setRDV_IN, ST } from '../etat.js';
import { shareXY } from '../gps/partage.js';
import { dijkstra, findMy, graphOr, placeNodes } from '../trajet/calcul.js';
import { extraOpt, fillPlaces, setDep, setPlaceFromItem } from '../trajet/lieux.js';
import { routeNow } from '../trajet/resultat.js';
/* ================= Rendez-vous à deux ================= */
const rdvOK = r =>
  !!r &&
  typeof r.id === 'string' &&
  isFinite(r.x) &&
  isFinite(r.y) &&
  isHM(r.t) &&
  isDay(r.d) &&
  typeof r.n === 'string';
export let RDV = load('tvi3.rdv', null),
  rdvPend = null;
if (!rdvOK(RDV)) RDV = null;
export const rdvLive = () => RDV && (RDV.d > todayStr() || (RDV.d === todayStr() && toMin(RDV.t) + 60 > nowMin()));
export const dayLbl = d =>
  d === todayStr()
    ? "aujourd'hui"
    : d === tomorrowStr()
      ? 'demain'
      : new Date(d + 'T12:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
export function rdvOpen(id) {
  const it = id === 'me' ? ME && { n: 'Ma position', x: ME.x, y: ME.y } : findItem(id);
  if (!it) return;
  const [x, y] = id === 'me' ? [it.x, it.y] : centerOf(it);
  rdvPend = { id: id === 'me' ? 'sh' + Math.round(x) + '_' + Math.round(y) : id, x, y };
  $('#rdvOn').checked = false;
  rdvWhenUI();
  const m = nowMin();
  const t = m < 600 ? 750 : Math.min(Math.ceil((m + 40) / 15) * 15, 1020);
  $('#rdvName').value = cut(it.n || 'Point de rendez-vous', 40);
  $('#rdvT').value = fmt(t);
  $('#rdvD').value = todayStr();
  $('#dlgRdv').classList.add('on');
}
function rdvWhenUI() {
  const on = $('#rdvOn').checked;
  $('#rdvWhen').hidden = !on;
  $('#rdvGo').textContent = on ? 'Enregistrer et envoyer' : 'Envoyer le lieu';
}
$('#rdvOn').onchange = () => {
  rdvWhenUI();
  if ($('#rdvOn').checked) $('#rdvT').focus();
};
function rdvLink(r) {
  const [lo, la] = unPRJ(r.x, r.y);
  return `${location.origin}${location.pathname}?pt=${la.toFixed(5)},${lo.toFixed(5)}&n=${encodeURIComponent(r.n)}&rdv=${r.t}&d=${r.d}`;
}
async function rdvShare(r) {
  const text = `Rendez-vous ${dayLbl(r.d)} à ${r.t.replace(':', 'h')} : ${r.n}`,
    url = rdvLink(r);
  try {
    if (navigator.share) {
      await navigator.share({ title: 'Rendez-vous ski', text, url });
      return;
    }
  } catch (e) {
    if (e.name === 'AbortError') return;
  }
  try {
    await navigator.clipboard.writeText(text + '\n' + url);
    toast('Lien du rendez-vous copié');
  } catch (e) {
    toast(text);
  }
}
$('#fRdv').addEventListener('submit', e => {
  e.preventDefault();
  if (!rdvPend) return;
  if (!$('#rdvOn').checked) {
    const n = $('#rdvName').value.trim() || 'Point';
    $('#dlgRdv').classList.remove('on');
    shareXY(n, rdvPend.x, rdvPend.y);
    return;
  }
  const t = $('#rdvT').value,
    d = isDay($('#rdvD').value) ? $('#rdvD').value : todayStr();
  if (!isHM(t)) {
    toast('Choisissez une heure');
    return;
  }
  RDV = { id: rdvPend.id, n: $('#rdvName').value.trim() || 'Rendez-vous', x: rdvPend.x, y: rdvPend.y, t, d };
  save('tvi3.rdv', RDV);
  $('#dlgRdv').classList.remove('on');
  fermerFiche();
  toast(`Rendez-vous ${dayLbl(d)} à ${t}`);
  rdvShare(RDV);
  signaler('aujourdhui');
});
$('#rdvCancel').onclick = () => $('#dlgRdv').classList.remove('on');
export function rdvRead() {
  try {
    const q = new URLSearchParams(location.search);
    const pt = q.get('pt'),
      t = q.get('rdv'),
      d = q.get('d');
    if (!pt || !isHM(t) || !isDay(d)) return;
    const [la, lo] = pt.split(',').map(Number);
    if (!isFinite(la) || !isFinite(lo)) return;
    const [x, y] = PRJ(lo, la);
    if (x < -3000 || x > 5000 || y < -3000 || y > 5000) return;
    const r = {
      id: 'sh' + Math.round(la * 1e5) + '_' + Math.round(lo * 1e5),
      n: cut(q.get('n') || 'Rendez-vous', 40),
      x,
      y,
      t,
      d
    };
    setRDV_IN(true);
    // un rendez-vous à venir, différent, existe déjà : on demande avant de l'écraser (voir rdvAsk)
    if (rdvLive() && !(RDV.id === r.id && RDV.t === r.t && RDV.d === r.d)) {
      rdvIn = r;
      return;
    }
    RDV = r;
    save('tvi3.rdv', RDV);
  } catch (e) {}
}
export let rdvIn = null; // rendez-vous reçu par lien, en attente de confirmation
export function rdvAsk() {
  if (!rdvIn) return;
  $('#rdvInTxt').textContent =
    `Vous avez déjà rendez-vous ${dayLbl(RDV.d)} à ${RDV.t} : ${RDV.n}. Le lien reçu propose ${dayLbl(rdvIn.d)} à ${rdvIn.t} : ${rdvIn.n}.`;
  $('#dlgRdvIn').classList.add('on');
}
$('#rdvInYes').onclick = () => {
  if (rdvIn) {
    RDV = rdvIn;
    save('tvi3.rdv', RDV);
    toast(`Rendez-vous remplacé : ${RDV.n}, ${dayLbl(RDV.d)} à ${RDV.t}`);
  }
  rdvIn = null;
  $('#dlgRdvIn').classList.remove('on');
  signaler('aujourdhui');
};
$('#rdvInNo').onclick = () => {
  rdvIn = null;
  $('#dlgRdvIn').classList.remove('on');
  toast('Rendez-vous actuel gardé');
};
export async function rdvCalc() {
  const o = $('#tdRdv');
  if (!o || !rdvLive() || RDV.d !== todayStr()) return;
  const T = toMin(RDV.t);
  if (!ME) {
    o.innerHTML = GEO ? raw('<button class="btn ghost" data-tact="gps">Quand partir ? (ma position)</button>') : '';
    return;
  }
  const G = await graphOr();
  if (!G || !ME || !RDV) return;
  const src = placeNodes(G, 'gps:'),
    dst = placeNodes(G, 'xy:' + RDV.x + ',' + RDV.y);
  if (!src.length || !dst.length) return;
  if (src.some(s => dst.includes(s)) || Math.hypot(ME.x - RDV.x, ME.y - RDV.y) < 15) {
    o.innerHTML = raw('<p><b>Vous y êtes.</b></p>');
    return;
  }
  const ok = m => {
    const R = dijkstra(G, src, dst, m, ST.lvl);
    return R && m + R.t / 60 <= T;
  };
  const now = nowMin();
  if (!ok(now)) {
    const R = dijkstra(G, src, dst, now, ST.lvl);
    o.innerHTML = html`<div class="warn">
      ${R ? html`En partant maintenant, arrivée vers ${fmt(now + R.t / 60)} : prévenez l'autre.` : 'Pas de trajet à votre niveau depuis votre position.'}
    </div>`;
    return;
  }
  let lo = now,
    hi = T;
  while (hi - lo > 2) {
    const m = (lo + hi) >> 1;
    ok(m) ? (lo = m) : (hi = m);
  }
  const R = dijkstra(G, src, dst, lo, ST.lvl),
    left = lo - 5 - now;
  o.innerHTML = html`<div class="res ${left < 10 ? 'bg-r' : 'bg-head'}">
    <div class="big">${left <= 0 ? 'Partez maintenant' : 'Partir avant ' + fmt(lo - 5)}</div>
    <div class="small resn">
      Trajet ${dur(R.t)} depuis votre position, marge de 5 min
      comprise${left > 0 ? ' · il reste ' + dur(left * 60) : ''}.
    </div>
  </div>`;
}
export function tdRdv() {
  if (!rdvLive()) return '';
  const today = RDV.d === todayStr(),
    left = toMin(RDV.t) - nowMin();
  return html`<div class="card rdvc">
    <h3>Rendez-vous ${dayLbl(RDV.d)} à ${RDV.t}</h3>
    <p class="rdvn">${RDV.n}</p>
    ${today && left > 0 ? html`<p class="small mt0">dans ${dur(left * 60)}</p>` : ''}
    <div id="tdRdv"></div>
    <div class="row mt8">
      <button class="btn acc" data-tact="rdvgo">Itinéraire</button
      ><button class="btn ghost" data-tact="rdvmap">Sur la carte</button
      ><button class="btn ghost" data-tact="rdvsh">Renvoyer</button>${findMy()}
    </div>
    <button class="rdvx" data-tact="rdvdel" aria-label="Supprimer le rendez-vous">✕</button>
  </div>`;
}
export function rdvAct(a) {
  if (!RDV) return;
  if (a === 'rdvsh') rdvShare(RDV);
  else if (a === 'rdvdel') {
    RDV = null;
    save('tvi3.rdv', null);
    signaler('aujourdhui');
  } else if (a === 'rdvmap') {
    go('vMap');
    focusOn(RDV.x, RDV.y, 5);
    if (findItem(RDV.id)) ouvrirFiche(RDV.id);
  } else if (a === 'rdvgo') {
    const it = findItem(RDV.id);
    if (it) setPlaceFromItem('to', RDV.id);
    else {
      extraOpt.to = ['xy:' + RDV.x + ',' + RDV.y, RDV.n];
      fillPlaces();
      $('#rTo').value = 'xy:' + RDV.x + ',' + RDV.y;
    }
    if (ME) $('#rFrom').value = 'gps:';
    setDep(depDefault());
    go('vToday');
    itMode('A');
    routeNow();
  }
}
