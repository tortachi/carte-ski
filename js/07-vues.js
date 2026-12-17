/*
 * Onglet Trajet (« Idées de journées »), recherche de pistes et lieux, statistiques « Mon séjour ».
 */
import { $, barW, html, isDay, isHM, key, km, pick, raw, save, showIn, svg, toast } from './01-outils.js';
import { CN, GR, PT } from './02-constantes.js';
import { IT, VILLAGES } from './03-plan-officiel.js';
import { DAY, LI, PI, PO, ST, STAY, WIDE, done, fav, mine, setPANEL, setStay } from './04-etat.js';
import { declutter, findItem } from './05-carte.js';
import { fillPlaces, homeDeadline, setROUTE, setROUTEV } from './06-trajet.js';
import { T3 } from './08-vue-3d.js';
import { optimizeDay, renderDay } from './09-meteo-soleil.js';
import { setREC, trkForget } from './10-gps.js';
import { renderCarnet } from './11-carnet.js';
import { TD_IT } from './12-aujourdhui.js';
import { renderPlan } from './15-outils-ski.js';
/* ================= Idées de journées ================= */
export const itP = t =>
  t.p
    // une piste notée noire peut être devenue naturide (noire non damée) avec le plan officiel
    .map(
      ([n, c]) =>
        PI.filter(p => p.n && key(p.n) === key(n) && (p.c === c || (c === 'n' && p.nat))).sort((a, b) => b.pL - a.pL)[0]
    )
    .filter(Boolean);
export function renderIt() {
  $('#itList').innerHTML = html`${IT.filter(t => t.id !== TD_IT).map(t => {
    const L = itP(t);
    return html`<div class="card">
      <h3><span class="lvl ${t.lvl}">${t.lvl === 'r' ? 'Rouge' : 'Noir'}</span>${t.n}</h3>
      <p>${t.d}</p>
      <ul class="itp">
        ${L.map(
          p =>
            html`<li>
              <span class="k-${p.c} dot"></span
              ><a class="inh" href="#" data-act="show" data-id="${p.id}"><b>${p.n}</b></a>
              <small>${CN[p.c]} · ${p.dz} m D-</small> ${done.has(p.id) ? '✓' : ''}
            </li>`
        )}
      </ul>
      <button class="btn ghost w100" data-act="it" data-id="${t.id}">Calculer cette journée</button>
    </div>`;
  })}`;
}
export function showIt(id) {
  const t = IT.find(x => x.id === id);
  if (!t) return;
  if (WIDE.matches) setPANEL('vToday');
  DAY.list = itP(t).map(p => p.id);
  save('tvi3.day', DAY);
  itMode('J');
  optimizeDay().then(() => {
    const b = $('#dShow');
    if (b) b.click();
  });
  $('#itIdeas').open = false;
  toast('Journée chargée dans « Ma journée »');
}
export function itMode(m) {
  const d = $(m === 'J' ? '#tdDay' : '#tdGo');
  d.open = true;
  if (m === 'J' && PI.length) {
    renderDay();
    renderIt();
  }
  if ($('#vToday').classList.contains('on')) requestAnimationFrame(() => showIn(d));
}
// « Ma journée » ouverte à la main : le planificateur se remplit à ce moment-là
$('#tdDay').addEventListener('toggle', () => {
  if ($('#tdDay').open && PI.length) {
    renderDay();
    renderIt();
  }
});
$('#bannerX').onclick = () => {
  svg.classList.remove('hl');
  $('#banner').classList.remove('on');
  $('#rSteps').classList.remove('on');
  $('#gRoute').innerHTML = '';
  setROUTE(null);
  setROUTEV(null);
  declutter();
  if (T3) T3.paint();
};

/* ================= Chercher ================= */
export function renderList() {
  const q = key($('#q').value || '');
  const m = s => key(s || '').includes(q);
  const so = $('#sort').value;
  const prow = p =>
    html`<div class="item">
      <button type="button" class="nm" data-act="show" data-id="${p.id}">
        <b><span class="k-${p.c} dot"></span>${p.n}</b
        ><small
          >${CN[p.c]} · ${km(p.L)} · ${p.dz} m D- · max ${p.max} %${p.g && GR[p.g] ? ' · ' + GR[p.g] : ''}</small
        ></button
      ><button class="tg f" aria-label="Favori" aria-pressed="${fav.has(p.id)}" data-act="fav" data-id="${p.id}">
        ${fav.has(p.id) ? '★' : '☆'}</button
      ><button class="tg d" aria-label="Faite" aria-pressed="${done.has(p.id)}" data-act="done" data-id="${p.id}">
        ✓
      </button>
    </div>`;
  const orow = (x, sub) =>
    html`<div class="item">
      <button type="button" class="nm" data-act="show" data-id="${x.id}"><b>${x.n}</b><small>${sub}</small></button
      ><button class="tg f" aria-label="Favori" aria-pressed="${fav.has(x.id)}" data-act="fav" data-id="${x.id}">
        ${fav.has(x.id) ? '★' : '☆'}
      </button>
    </div>`;
  const srt = so === 'n' ? (a, b) => a.n.localeCompare(b.n, 'fr') : (a, b) => b[so] - a[so];
  const h = [];
  if (so === 'n') {
    for (const c of ['n', 'r', 'f', 'b', 'v']) {
      const ps = PI.filter(p => p.n && p.c === c && m(p.n)).sort(srt);
      if (ps.length)
        h.push(
          html`<div class="grp">
            <h3><span class="k-${c} dot"></span>${CN[c]}${c === 'f' ? '' : 's'} (${ps.length})</h3>
            ${ps.map(prow)}
          </div>`
        );
    }
  } else {
    const ps = PI.filter(p => p.n && m(p.n))
      .sort(srt)
      .slice(0, 80);
    h.push(
      html`<div class="grp">
        <h3>Pistes par ${$('#sort').selectedOptions[0].text.toLowerCase()}</h3>
        ${ps.map(prow)}
      </div>`
    );
  }
  const ls = LI.filter(l => l.t !== 'Tapis' && !l.hide && m(l.n)).sort((a, b) => a.n.localeCompare(b.n, 'fr'));
  if (ls.length && (q || so === 'n'))
    h.push(
      html`<div class="grp">
        <h3>Remontées (${ls.length})</h3>
        ${ls.map(l => orow(l, l.t + ' · +' + (l.top - l.bot) + ' m · ' + km(l.L)))}
      </div>`
    );
  const rs = PO.filter(o => o.t === 'resto' && o.n && m(o.n)).sort((a, b) => a.n.localeCompare(b.n, 'fr'));
  if (rs.length && q)
    h.push(
      html`<div class="grp">
        <h3>Restaurants (${rs.length})</h3>
        ${rs.map(o => orow(o, o.vil ? 'Restaurant du village' : "Restaurant d'altitude"))}
      </div>`
    );
  $('#list').innerHTML = h.length ? html`${h}` : raw('<p class="lead">Aucun résultat.</p>');
}
$('#q').addEventListener('input', () => {
  const e = !$('#q').value.trim();
  $('.nearbox').hidden = !e;
  renderList();
});
$('#sort').addEventListener('change', renderList);

/* ================= Mon séjour ================= */
export function renderMe() {
  // les chiffres du séjour (#stats) sont calculés avec le carnet, jour par jour : renderCarnet (js/11-carnet.js)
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
  homeDeadline();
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
  'tvi3.etatp',
  'tvi3.err'
]);
function resetKeys() {
  const ks = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k2 = localStorage.key(i);
      if (k2 && (k2.startsWith('tvi2.') || (k2.startsWith('tvi3.') && !RESET_KEEP.has(k2)))) ks.push(k2);
    }
  } catch (e) {}
  return ks;
}
$('#fReset').addEventListener('submit', e => {
  e.preventDefault();
  // la trace GPS gardée en mémoire ne doit pas être réécrite juste avant le rechargement
  setREC(false);
  trkForget();
  resetKeys().forEach(k2 => {
    try {
      localStorage.removeItem(k2);
    } catch (e) {}
  });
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
