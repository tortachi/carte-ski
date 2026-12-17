/*
 * Départ et arrivée d'un trajet : listes de lieux, point choisi sur la carte, heure de départ, niveau.
 */
import { depDefault } from '../base/constantes.js';
import { ecouter, signaler } from '../base/evenements.js';
import { $, fmt, GEO, html, raw } from '../base/outils.js';
import { VILLAGES } from '../base/plan-officiel.js';
import { load, save } from '../base/stockage.js';
import { setPickMode } from '../carte/deplacement.js';
import { go } from '../ecrans/navigation.js';
import { findItem, LI, mine, PO, ST } from '../etat.js';
export let extraOpt = { from: null, to: null };
export function fillPlaces() {
  const og = (l, a) =>
    html`<optgroup label="${l}">${a.map(([v, n]) => html`<option value="${v}">${n}</option>`)}</optgroup>`;
  const home = VILLAGES.find(v => v[0] === ST.home) || VILLAGES[0];
  const vil = VILLAGES.filter(v => v[0] !== 'valdaille').map(v => ['v:' + v[0], v[1]]);
  const rest = PO.filter(o => o.t === 'resto' && !o.vil && o.n)
    .sort((a, b) => a.n.localeCompare(b.n, 'fr'))
    .map(o => ['o:' + o.id, o.n]);
  const tops = LI.map((l, i) => [l, i])
    .filter(([l]) => l.t !== 'Tapis' && !l.hide && l.t !== 'Fil neige' && !/^(Téléski|Télésiège|Télécabine)$/.test(l.n))
    .sort((a, b) => a[0].n.localeCompare(b[0].n, 'fr'));
  const my = mine.map(m => ['m:' + m.id, m.n]);
  const gpsO = GEO ? og('Position', [['gps:', 'Ma position (GPS)']]) : '';
  for (const w of ['from', 'to', 'day']) {
    const sel = $(w === 'from' ? '#rFrom' : w === 'to' ? '#rTo' : '#dFrom');
    const cur = sel.value;
    const ex = w === 'day' ? null : extraOpt[w];
    sel.innerHTML = html`${
      w === 'to'
        ? raw('<option value="">Choisir l’arrivée…</option>')
        : w === 'from'
          ? raw('<option value="">Choisir le départ…</option>')
          : ''
    }${w === 'day' ? '' : og('Sur la carte', [['pick:', 'Choisir sur la carte…']])}${ex ? og('Point choisi', [ex]) : ''}${gpsO}${og('Maison', [['home:', w === 'day' ? 'Maison · ' + home[1] : 'Maison']])}${og('Villages', vil)}${og("Restaurants d'altitude", rest)}${og(
      'Haut des remontées',
      tops.map(([l, i]) => ['lt:' + i, l.n + ' (haut, ' + l.top + ' m)'])
    )}${og(
      'Bas des remontées',
      tops.map(([l, i]) => ['lb:' + i, l.n + ' (bas, ' + l.bot + ' m)'])
    )}${my.length ? og('Mes points', my) : ''}`;
    if (cur && [...sel.options].some(o => o.value === cur)) sel.value = cur;
  }
}
export function setPlaceFromItem(w, id) {
  const it = findItem(id);
  if (!it) return;
  let v, n;
  if (it.k === 'p') {
    v = 'pt:' + id; // une piste : départ et arrivée se font en haut (on vient la skier ou on part d'en haut)
    n = 'Départ de ' + (it.n || 'la piste');
  } else if (it.k === 'l') {
    v = (w === 'to' ? 'lb:' : 'lt:') + it.i;
    n = it.n + (w === 'to' ? ' (bas)' : ' (haut)');
  } else {
    v = (it.own ? 'm:' : 'o:') + id;
    n = it.n || 'Point';
  }
  extraOpt[w] = [v, n];
  fillPlaces();
  $(w === 'from' ? '#rFrom' : '#rTo').value = v;
}
export function pickAt(w, x, y) {
  setPickMode(null);
  $('#pickhint').classList.remove('on');
  extraOpt[w] = ['xy:' + x + ',' + y, 'Point touché sur la carte'];
  fillPlaces();
  $(w === 'from' ? '#rFrom' : '#rTo').value = 'xy:' + x + ',' + y;
  go('vToday');
  signaler('calculer-trajet');
}
// « Choisir sur la carte… » : une option des listes De / À (plus clair qu'une icône à côté)
function startPick(w) {
  setPickMode(w);
  go('vMap');
  $('#pickhint').textContent =
    w === 'from' ? 'Touchez la carte pour choisir le départ' : "Touchez la carte pour choisir l'arrivée";
  $('#pickhint').classList.add('on');
}
for (const w of ['from', 'to']) {
  const sel = $(w === 'from' ? '#rFrom' : '#rTo');
  sel.addEventListener('focus', () => (sel.dataset.prev = sel.value));
  sel.addEventListener('change', () => {
    if (sel.value !== 'pick:') return (sel.dataset.prev = sel.value);
    sel.value = sel.dataset.prev || (w === 'from' ? 'home:' : '');
    startPick(w);
  });
}
export function initRoute() {
  fillPlaces();
  $('#rFrom').value = 'home:';
  // dernière destination demandée (sinon rien d'imposé : « Choisir l'arrivée… »)
  const rto = load('tvi3.rto', '');
  $('#rTo').value = [...$('#rTo').options].some(o => o.value === rto) ? rto : '';
  setDep(depDefault());
  $('#rDep').addEventListener('input', () => setDep(null, true));
  setLvl(ST.lvl);
  $('#rLvl').onclick = e => {
    const b = e.target.closest('[data-l]');
    if (b) {
      setLvl(+b.dataset.l);
      ST.lvl = +b.dataset.l;
      save('tvi3.set', ST);
    }
  };
  $('#rSwap').onclick = () => {
    const a = $('#rFrom').value,
      b = $('#rTo').value;
    [extraOpt.from, extraOpt.to] = [extraOpt.to, extraOpt.from];
    fillPlaces();
    $('#rFrom').value = b;
    $('#rTo').value = a;
  };
  $('#rNow').onclick = () => setDep(depDefault());
  $('#rGo').onclick = () => signaler('trajet');
  document.querySelectorAll('.noBus').forEach(c => {
    c.checked = !!ST.nobus;
    c.onchange = () => {
      ST.nobus = c.checked;
      save('tvi3.set', ST);
      document.querySelectorAll('.noBus').forEach(x => (x.checked = ST.nobus));
      signaler('heure-limite');
      signaler('aujourdhui');
    };
  });
  $('#rFrom').onchange = () => signaler('heure-limite');
}
/* Heure de départ du calcul de trajet. Posée au lancement, elle vieillissait avec l'appli restée ouverte
 * en arrière-plan : à 14 h, le trajet partait encore de 9 h (arrivée et fermetures fausses). Elle suit
 * donc l'heure, sauf si on l'a choisie soi-même (gardée 2 h, le temps de préparer un trajet). */
export function setDep(m, manual) {
  const el = $('#rDep');
  if (m !== null) el.value = fmt(m);
  el.dataset.at = Date.now();
  el.dataset.manual = manual ? '1' : '';
}
export function depRefresh() {
  const el = $('#rDep'),
    age = (Date.now() - (+el.dataset.at || 0)) / 60000;
  if (age > (el.dataset.manual ? 120 : 10)) setDep(depDefault());
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') depRefresh();
});
function setLvl(l) {
  document.querySelectorAll('#rLvl button').forEach(b => b.setAttribute('aria-pressed', +b.dataset.l === l));
}
// toucher la carte en mode « choisir un lieu » (voir carte/deplacement.js)
ecouter('lieu-choisi', pickAt);
ecouter('mes-points', fillPlaces);
