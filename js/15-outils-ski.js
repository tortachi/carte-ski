/*
 * Le plus proche, dernière descente idéale, planning des 7 jours, mode gants,
 * mise à jour forcée, puis démarrage de l'appli (chargement de data.json et init()).
 */
import {
  $,
  addDays,
  barW,
  dur,
  fmt,
  HOSTED,
  html,
  km,
  load,
  nowMin,
  obj,
  ouvrirStockage,
  raw,
  save,
  svg,
  toast,
  toMin,
  vp
} from './01-outils.js';
import { IT } from './03-plan-officiel.js';
import { GUIDE, LI, ME, PO, ST, STAY, VH, VW, X0, Y0, bootFail, init } from './04-etat.js';
import { findItem } from './05-carte.js';
import {
  NOGR,
  dijkstra,
  graphOr,
  lastRoute,
  placeNodes,
  routeCoords,
  routeNow,
  routeView,
  setDep,
  setPlaceFromItem,
  showRoute,
  summarize
} from './06-trajet.js';
import { itMode, showIt } from './07-vues.js';
import { chargerMeteo, ciel, todayStr, WX, wxVal } from './09-meteo-soleil.js';
import { trkFlush } from './10-gps.js';
import { go } from './11-carnet.js';
import { renderToday } from './12-aujourdhui.js';
import { nearK } from './logique/reseau.js';
/* ================= Le plus proche ================= */
const NEAR_CATS = [
  ['wc', 'Toilettes', o => o.t === 'serv' && o.sv.includes('wc')],
  ['manger', 'Manger', o => o.t === 'resto'],
  ['hs', 'Salle hors-sac', o => o.t === 'serv' && o.sv.includes('hs')],
  ['sec', 'Poste de secours', o => o.t === 'serv' && o.sv.includes('sec')]
];
export let nearCat = null;
export async function renderNear() {
  const o = $('#nearOut');
  document.querySelectorAll('#nearTabs button').forEach(b => b.setAttribute('aria-pressed', b.dataset.c === nearCat));
  if (!nearCat) {
    o.innerHTML = '';
    return;
  }
  o.innerHTML = raw('<p class="small">Recherche…</p>');
  const cat0 = nearCat;
  const G = await graphOr();
  if (!G) {
    o.innerHTML = NOGR;
    return;
  }
  const from = ME
    ? { x: ME.x, y: ME.y, lab: 'votre position' }
    : (() => {
        const c = viewCenter();
        return { x: c[0], y: c[1], lab: 'le centre de la carte' };
      })();
  const src = nearK(G, from.x, from.y),
    now = nowMin(),
    tree = dijkstra(G, src, [], now, ST.lvl, { full: true });
  if (nearCat !== cat0) return;
  const test = NEAR_CATS.find(c => c[0] === nearCat)[2];
  const L = PO.filter(test)
    .map(p => {
      let best = Infinity;
      nearK(G, p.x, p.y).forEach(n => {
        const d = tree[n] + (Math.hypot(G.X[2 * n] - p.x, G.X[2 * n + 1] - p.y) * 10) / 1.2;
        if (d < best) best = d;
      });
      return { p, t: best, d: Math.hypot(p.x - from.x, p.y - from.y) * 10 };
    })
    .filter(r => isFinite(r.t))
    .sort((a, b) => a.t - b.t)
    .slice(0, 5);
  const head = html`<p class="small">
    Depuis ${from.lab}${ME ? '' : " (le GPS n'a pas encore trouvé votre position)"}, à votre niveau, remontées ouvertes
    à ${fmt(now)}.
  </p>`;
  if (!L.length) {
    o.innerHTML = html`${head}${raw('<div class="warn">Rien d\'accessible à votre niveau depuis ici pour le moment.</div>')}`;
    return;
  }
  o.innerHTML = html`${head}${L.map(
    ({ p, t, d }) =>
      html`<div class="item">
        <button type="button" class="nm" data-act="show" data-id="${p.id}">
          <b>${p.n}</b
          ><small
            >${t < 90 ? 'Vous y êtes' : '≈ ' + dur(t)} · ${km(d)} à vol d'oiseau${p.vil ? ' · au village' : ''}</small
          ></button
        ><button class="btn ghost sm" data-tact="neargo" data-id="${p.id}">Y aller</button>
      </div>`
  )}`;
}
function viewCenter() {
  try {
    const vb = svg.viewBox.baseVal;
    const p = svg.createSVGPoint();
    p.x = vb.x + vb.width / 2;
    p.y = vb.y + vb.height / 2;
    const m = vp.getCTM().inverse();
    const q = p.matrixTransform(m);
    return [q.x, q.y];
  } catch (e) {
    return [X0 + VW / 2, Y0 + VH / 2];
  }
}
export function nearGo(id) {
  const it = findItem(id);
  if (!it) return;
  if (ME) $('#rFrom').value = 'gps:';
  setPlaceFromItem('to', id);
  setDep(nowMin());
  go('vToday');
  itMode('A');
  routeNow().then(() => {
    if (lastRoute) showRoute();
  });
}

/* ================= Dernière descente idéale ================= */
// Montée par une remontée encore ouverte, puis la plus longue descente À SKIS jusqu'à la maison (sans remontée ni navette).
export function skiHome(G, top) {
  G.sh = G.sh || {};
  // le rythme change la durée de la descente : il fait partie de la clé (sinon durée de l'ancien rythme)
  const kk = top + '|' + ST.lvl + '|' + ST.home + '|' + ST.pace;
  if (kk in G.sh) return G.sh[kk];
  const R = dijkstra(G, [top], placeNodes(G, 'home:'), 1110, ST.lvl);
  let ok =
    !!R &&
    R.path.every(j => {
      const t = G.ty[j];
      return t !== 1 && t !== 3 && t !== 4 && t !== 6;
    });
  return (G.sh[kk] = ok ? { R, S: summarize(G, R) } : null);
}
async function bestLastRun() {
  const G = await graphOr();
  if (!G || !ME) return null;
  const now = nowMin(),
    src = nearK(G, ME.x, ME.y),
    home = placeNodes(G, 'home:');
  if (src.some(s => home.includes(s))) return { atHome: true };
  const tree = dijkstra(G, src, [], now, ST.lvl, { full: true });
  let best = null;
  LI.forEach((l, i) => {
    if (l.hide || l.t === 'Tapis' || l.t === 'Fil neige' || !G.lift[i]) return;
    const top = G.lift[i][1];
    if (!isFinite(tree[top])) return;
    const D = skiHome(G, top);
    if (!D) return;
    const sc = D.S.ski + D.S.desc * 2;
    if (!best || sc > best.sc) best = { sc, i, top, D, arrTop: now + tree[top] / 60 };
  });
  if (!best) return null;
  const ok = m => !!dijkstra(G, src, [best.top], m, ST.lvl);
  let lo = now,
    hi = toMin(ST.close) + 5;
  if (!ok(lo)) return null;
  while (hi - lo > 2) {
    const m = (lo + hi) >> 1;
    ok(m) ? (lo = m) : (hi = m);
  }
  const R1 = dijkstra(G, src, [best.top], now, ST.lvl);
  best.R1 = R1;
  best.S1 = summarize(G, R1);
  best.latest = lo;
  best.G = G;
  return best;
}
export async function tdLastCalc() {
  const o = $('#tdLast');
  if (!o || !ME) return;
  const B = await bestLastRun();
  if (!$('#tdLast')) return;
  if (!B) {
    o.innerHTML = raw(
      "<p>Plus de grande descente possible jusqu'à la maison à votre niveau : suivez l'heure limite de retour.</p>"
    );
    return;
  }
  if (B.atHome) {
    o.innerHTML = raw('<p>Vous êtes à la maison.</p>');
    return;
  }
  const l = LI[B.i],
    S = B.D.S,
    arr = Math.max(B.arrTop, nowMin()) + B.D.R.t / 60;
  const names = [...new Set(S.steps.filter(s => s.kind === 'p' && s.lab).map(s => s.lab))].slice(0, 5);
  o.innerHTML = html`<div class="res">
      <div class="big">Par ${l.n}</div>
      <div class="small resn">
        ${B.latest - nowMin() <= 2 ? 'Partez maintenant' : "Partez d'ici au plus tard à " + fmt(B.latest)} pour prendre
        ${l.n}, puis ${km(S.ski)} de descente (${Math.round(S.desc)} m D-) jusqu'à la maison. En partant maintenant,
        arrivée vers ${fmt(arr)}.
      </div>
    </div>
    <p class="my6 small">Par ${names.join(' → ')}</p>
    <button class="btn acc w100" data-tact="lastshow">Voir sur la carte</button>`;
  lastRunCache = B;
}
let lastRunCache = null;
export function lastShow() {
  const B = lastRunCache;
  if (!B) return;
  const l = LI[B.i];
  const steps = [...B.S1.steps, ...B.D.S.steps];
  routeView({
    title: 'Dernière descente par ' + l.n,
    sub: `${km(B.D.S.ski)} de descente · ${Math.round(B.D.S.desc)} m D- · montée au plus tard vers ${fmt(B.latest)}`,
    segs: [...routeCoords({ G: B.G, R: B.R1 }), ...routeCoords({ G: B.G, R: B.D.R })],
    steps,
    num: true
  });
  go('vMap');
}

/* ================= Planning des 7 jours ================= */
// Secteurs : hauteur (1 = très exposé au vent et au jour blanc), forêt (1 = skiable par mauvais temps), idée de journée associée
const SECT = [
  {
    id: 'gm',
    n: 'Glacier de la Grande Motte',
    s: 'Tignes',
    hi: 1,
    fo: 0,
    it: 'i3',
    d: 'le plus haut du domaine (3 456 m)'
  },
  {
    id: 'is',
    n: 'Iseran, Pissaillas et Fornet',
    s: "Val d'Isère",
    hi: 1,
    fo: 0.4,
    it: 'i5',
    d: 'glacier du Pissaillas puis forêt du Fornet'
  },
  {
    id: 'gt',
    n: 'Grand tour Val ↔ Tignes',
    s: "Val d'Isère et Tignes",
    hi: 0.6,
    fo: 0.1,
    it: 'i1',
    d: 'Bellevarde, La Daille, Tignes'
  },
  {
    id: 'bd',
    n: 'Bellevarde et La Daille',
    s: "Val d'Isère",
    hi: 0.5,
    fo: 0.5,
    it: null,
    d: 'Face, Coupe du Monde, mélèzes de La Daille'
  },
  {
    id: 'so',
    n: 'Solaise et Le Fornet',
    s: "Val d'Isère",
    hi: 0.5,
    fo: 0.6,
    it: null,
    d: 'plateau de Solaise et forêt du Fornet'
  },
  {
    id: 'br',
    n: 'Aiguille Percée et Les Brévières',
    s: 'Tignes',
    hi: 0.4,
    fo: 1,
    it: 'i4',
    d: 'longues descentes dans les arbres vers Les Brévières'
  }
];
export function stayDays() {
  const out = [];
  for (let d = STAY.from; d <= STAY.to && out.length < 366; d = addDays(d, 1)) out.push(d);
  return out;
}
function dayWx(d) {
  if (!WX) return null;
  const v = (i, k, h) => wxVal(i, k, h * 60, d);
  if (v(1, 'temperature_2m', 12) === null) return null;
  const H = [9, 10, 11, 12, 13, 14, 15, 16],
    avg = a => a.reduce((x, y) => x + y, 0) / a.length;
  const pd = addDays(d, -1);
  let night = 0;
  for (let h = 0; h < 8; h++) night += v(1, 'snowfall', h) || 0;
  for (let h = 18; h < 24; h++) night += wxVal(1, 'snowfall', h * 60, pd) || 0;
  return {
    gust: Math.max(...H.map(h => v(2, 'wind_gusts_10m', h) || 0)),
    cloud: avg(H.map(h => v(1, 'cloud_cover', h) ?? 50)),
    vis: Math.min(...H.map(h => v(1, 'visibility', h) ?? 1e5)),
    night,
    t: v(1, 'temperature_2m', 12),
    code: v(1, 'weather_code', 12)
  };
}
function secScore(S, w) {
  if (!w) return 0;
  let s = 0;
  if (w.gust >= 80) s -= 6 * S.hi;
  else if (w.gust >= 60) s -= 3 * S.hi;
  const blanc = w.cloud >= 85 || w.vis < 2000;
  if (blanc) s += 3 * S.fo - 3 * S.hi * (1 - S.fo);
  if (w.cloud < 40 && w.gust < 45) s += 2 * S.hi;
  if (w.night >= 10) s += 1 + S.hi;
  return s;
}
export function secWhy(S, w) {
  if (!w) return 'Prévision pas encore disponible : proposition provisoire pour varier les secteurs.';
  const r = [];
  if (w.gust >= 60)
    r.push(
      S.hi >= 0.8
        ? `vent fort en altitude (rafales ${Math.round(w.gust)} km/h)`
        : `à l'abri du vent fort (rafales ${Math.round(w.gust)} km/h en haut)`
    );
  if (w.cloud >= 85 || w.vis < 2000)
    r.push(S.fo >= 0.6 ? 'jour blanc probable : les arbres donnent du relief' : 'jour blanc probable');
  if (w.cloud < 40 && w.gust < 45) r.push('grand beau et calme : idéal pour monter haut');
  if (w.night >= 10) r.push(`${Math.round(w.night)} cm de fraîche la nuit`);
  return r.length ? r.join(' · ') : 'temps sans contrainte : on varie les secteurs';
}
export function makePlan() {
  const days = stayDays(),
    manual = obj(load('tvi3.plan', {})),
    plan = {},
    used = {};
  days.forEach(d => {
    if (SECT.some(s => s.id === manual[d])) used[manual[d]] = (used[manual[d]] || 0) + 1;
  });
  let prev = null;
  days.forEach(d => {
    const w = dayWx(d);
    let S = SECT.find(s => s.id === manual[d]);
    if (!S) {
      let best = null,
        bs = -1e9;
      SECT.forEach(s => {
        const sc =
          secScore(s, w) - 2.5 * (used[s.id] || 0) - (prev === s.id ? 4 : 0) + (w ? 0 : -SECT.indexOf(s) * 0.01);
        if (sc > bs) {
          bs = sc;
          best = s;
        }
      });
      S = best;
      used[S.id] = (used[S.id] || 0) + 1;
    }
    plan[d] = { S, w, manual: !!manual[d] };
    prev = S.id;
  });
  return plan;
}
function wxShort(w) {
  if (!w) return '';
  const sky = w.vis < 2000 ? 'jour blanc' : ciel(w.cloud, ['grand beau', 'soleil et nuages', 'nuageux', 'couvert']);
  return `${sky} · ${Math.round(w.t)}° à 2 800 m · rafales ${Math.round(w.gust)} km/h${w.night >= 3 ? ' · ' + Math.round(w.night) + ' cm la nuit' : ''}`;
}
export function renderPlan() {
  const o = $('#planOut');
  if (!o) return;
  const P = makePlan(),
    t = todayStr();
  const cov = Object.values(P).filter(x => x.w).length;
  o.innerHTML = html`<p class="small">
      Un secteur par jour, choisi selon la
      météo${cov ? html` (prévision pour ${cov} jour${cov > 1 ? 's' : ''} sur ${Object.keys(P).length}, tendance au-delà de 3 jours)` : ' : provisoire tant que la prévision ne couvre pas vos dates'}.
      Changez-le si vous préférez.
    </p>
    ${Object.entries(P).map(([d, { S, w, manual }]) => {
      const lbl = new Date(d + 'T12:00').toLocaleDateString('fr-FR', {
        weekday: 'long',
        day: 'numeric',
        month: 'long'
      });
      const short = new Date(d + 'T12:00').toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric' });
      const past = d < t;
      return html`<div class="card plan${d === t ? ' today' : ''}${past ? ' past' : ''}">
        <div class="prow">
          <h4 class="pday">${short}${d === t ? raw("<small>aujourd'hui</small>") : ''}</h4>
          <select data-plan="${d}" aria-label="Secteur du ${lbl}">
            ${SECT.map(s => html`<option value="${s.id}" ${s.id === S.id ? ' selected' : ''}>${s.n}</option>`)}
            <option value="">— automatique —</option>
          </select>
        </div>
        <p class="small pwhy">
          ${w ? html`<b>${wxShort(w)}</b><br />` : ''}${manual ? 'Votre choix. ' : w ? secWhy(S, w) + ' ' : ''}${S.s} :
          ${S.d}.
        </p>
        ${past ? '' : html`<button class="lnk plnk" data-tact="planday" data-id="${S.id}">Préparer cette journée ›</button>`}
      </div>`;
    })}`;
}
document.addEventListener('change', e => {
  const s = e.target.closest('[data-plan]');
  if (!s) return;
  const m = obj(load('tvi3.plan', {}));
  if (s.value) m[s.dataset.plan] = s.value;
  else delete m[s.dataset.plan];
  save('tvi3.plan', m);
  renderPlan();
  if ($('#vToday').classList.contains('on')) renderToday();
});
export function planDay(id) {
  const S = SECT.find(s => s.id === id);
  if (!S) return;
  const t = S.it && IT.find(x => x.id === S.it);
  if (t && (t.lvl === 'r' || ST.lvl >= 3) && ST.lvl >= 2) {
    showIt(t.id);
    return;
  }
  go('vToday');
  itMode('J');
  toast('Secteur ' + S.n + ' : ajoutez-y des pistes, ou touchez Suggérer');
}

/* ================= Mode gants ================= */
export function applyGlove() {
  document.body.classList.toggle('gloves', !!ST.glove);
  $('#sGlove').checked = !!ST.glove;
}

/* ================= Mise à jour de l'appli (service worker, sw.js) =================
 * Une nouvelle version se télécharge en entier en arrière-plan puis attend (« waiting ») : si le réseau coupe,
 * la carte hors ligne reste intacte. Elle ne prend la main qu'à un moment sûr, choisi ici :
 *  - au démarrage (version téléchargée lors d'une visite précédente) ;
 *  - quand l'appli passe en arrière-plan ou en revient (le rechargement passe inaperçu) ;
 *  - avec le bouton « Version … » en bas de Séjour.
 * Jamais pendant un guidage GPS. La page se recharge aussitôt : elle ne mélange jamais son code avec les fichiers
 * d'une autre version (avant, la nouvelle version prenait la main pendant que l'ancien code tournait encore,
 * et la vue 3D chargeait alors les fichiers de la nouvelle). */
const SW = HOSTED && 'serviceWorker' in navigator ? navigator.serviceWorker : null;
// version qui gère la page : quand elle est remplacée par une autre, la page se recharge. Au tout premier
// lancement, il n'y en a pas encore : cette première prise en main ne recharge pas (rien à remplacer).
let swCtl = SW && SW.controller,
  swReg = null,
  swReloading = false;
function swApply(force) {
  const w = swReg && swReg.waiting;
  if (!w || !SW.controller || (!force && GUIDE)) return false;
  trkFlush(); // trace GPS en cours : écrite avant le rechargement (l'enregistrement reprend ensuite tout seul)
  w.postMessage('skip');
  return true;
}
if (SW) {
  SW.addEventListener('controllerchange', () => {
    if (!swCtl) {
      swCtl = SW.controller;
      return;
    }
    if (swReloading) return;
    swReloading = true;
    if (verBusy) toast('Nouvelle version installée');
    setTimeout(() => location.reload(), verBusy ? 400 : 0);
  });
  SW.getRegistration()
    .then(r => {
      if (r && !swReg) swReg = r;
      swApply();
    })
    .catch(() => {});
  document.addEventListener('visibilitychange', () => swApply());
}
/* Progression du téléchargement de la carte hors ligne (premier lancement, environ 14 Mo).
 * Le service worker envoie { type: 'sw-progres', fait, total } pendant son installation (tools/sw-body.js).
 * Au premier lancement seulement (aucune version installée), un bandeau prévient (Wi-Fi conseillé) et montre
 * le pourcentage, puis confirme que la carte marche hors ligne. Une mise à jour, elle, reste discrète. */
const premierLancement = SW && !SW.controller;
function dlBar(fait, total) {
  let el = $('#dlBar');
  if (!el) {
    el = document.createElement('div');
    el.id = 'dlBar';
    el.className = 'dlbar';
    el.setAttribute('role', 'status');
    el.innerHTML = html`<span id="dlTxt"></span><i class="dlp"><b id="dlP" data-w="0"></b></i>`;
    document.body.appendChild(el);
  }
  const pc = Math.floor((100 * fait) / total);
  if (fait >= total) {
    $('#dlTxt').textContent = 'Carte prête : elle marche maintenant sans réseau.';
    setTimeout(() => el.remove(), 4000);
  } else $('#dlTxt').textContent = `Téléchargement de la carte hors ligne : ${pc} % (Wi-Fi conseillé, environ 14 Mo)`;
  $('#dlP').dataset.w = pc;
  barW(el);
}
if (SW && premierLancement)
  SW.addEventListener('message', e => {
    const d = e.data;
    if (d && d.type === 'sw-progres' && d.total > 0) dlBar(d.fait, d.total);
  });

// appelé une fois l'appli affichée : le premier téléchargement (14 Mo) ne ralentit pas le démarrage
export function swRegister() {
  if (!SW) return;
  if (premierLancement) dlBar(0, 1);
  SW.register('sw.js')
    .then(r => {
      swReg = r;
      r.addEventListener('updatefound', () => {
        const w = r.installing;
        w &&
          w.addEventListener('statechange', () => {
            if (w.state === 'installed' && SW.controller && !verBusy)
              toast("Nouvelle version prête : elle s'installera quand vous quitterez l'appli");
          });
      });
    })
    .catch(() => {});
}
// attend la fin du téléchargement d'une nouvelle version : le service worker en attente, ou null si elle a échoué
export const swInstalled = reg => {
  if (reg.waiting) return Promise.resolve(reg.waiting);
  let res;
  const done = new Promise(r => (res = r));
  const watch = w =>
    w &&
    w.addEventListener('statechange', () => {
      if (w.state === 'installed') res(reg.waiting || w);
      else if (w.state === 'redundant') res(null);
    });
  watch(reg.installing);
  // écouteur retiré dès la réponse : avant, chaque appui sur « Version » en ajoutait un de plus
  const onFound = () => watch(reg.installing);
  reg.addEventListener('updatefound', onFound);
  done.then(() => reg.removeEventListener('updatefound', onFound));
  return done;
};

/* Bouton discret « Version … » en bas de Séjour */
const verOf = t => {
  const m = /ski-([0-9a-f]{10})/.exec(t || '');
  return m ? m[1] : null;
};
// version en service : demandée au service worker (pendant une mise à jour, deux caches ski-… coexistent) ;
// à défaut (version plus ancienne qui ne répond pas), lue dans le nom du cache
export async function verCur() {
  try {
    const c = SW && SW.controller;
    if (c) {
      const v = await new Promise(res => {
        const ch = new MessageChannel();
        ch.port1.onmessage = e => res(verOf(e.data));
        c.postMessage('ver', [ch.port2]);
        setTimeout(() => res(null), 1000);
      });
      if (v) return v;
    }
    const k = (await caches.keys()).find(k => /^ski-[0-9a-f]{10}$/.test(k));
    return k ? k.slice(4) : null;
  } catch (e) {
    return null;
  }
}
async function verShow() {
  const v = await verCur();
  $('#verN').textContent = v ? v.slice(0, 7) : HOSTED ? 'non installée' : 'locale';
}
let verBusy = false;
export async function verUpdate() {
  if (verBusy) return;
  const b = $('#verB'),
    lab = t => {
      b.firstChild.textContent = t + ' ';
    };
  if (!SW) {
    location.reload();
    return;
  }
  verBusy = true;
  b.classList.add('busy');
  lab('Recherche…');
  const done = msg => {
    verBusy = false;
    b.classList.remove('busy');
    lab('Version');
    if (msg) toast(msg);
  };
  try {
    const reg = swReg || (await SW.getRegistration());
    if (!reg || !SW.controller) {
      done();
      location.reload();
      return;
    }
    swReg = reg;
    // version déjà téléchargée qui attend : on la prend, même sans réseau
    if (swApply(true)) return;
    if (!navigator.onLine) {
      done('Pas de réseau : la mise à jour se fait en wifi ou en 4G');
      return;
    }
    const r = await fetch('sw.js?v=' + Date.now(), { cache: 'no-store' });
    if (!r.ok) throw 0;
    const neu = verOf(await r.text()),
      cur = await verCur();
    if (neu && cur && neu === cur) {
      done('Vous avez déjà la dernière version');
      return;
    }
    lab('Téléchargement…');
    const w = await Promise.race([
      swInstalled(reg),
      reg.update().then(() => new Promise(res => setTimeout(() => res(null), 180000)))
    ]);
    if (!w || !swApply(true))
      done("Mise à jour pas terminée : réessayez avec un meilleur réseau. L'ancienne version reste utilisable.");
  } catch (e) {
    done('Impossible de joindre le site : réessayez plus tard');
  }
}
$('#verB').onclick = verUpdate;
verShow();

/* ================= Démarrage ================= */
// Lancé en dernier : tous les modules sont chargés.
// data.json et le stockage (IndexedDB : traces GPS, météo) sont lus en même temps
const lireDonnees = fetch('data.json').then(r => {
  if (!r.ok) throw 0;
  return r.json();
});
Promise.all([lireDonnees, ouvrirStockage()])
  .then(([D]) => {
    chargerMeteo();
    try {
      init(D);
    } catch (e) {
      console.error(e);
      bootFail(true);
    }
  })
  .catch(() => bootFail(false));

// modifiées depuis d'autres fichiers (un import ne peut pas être réaffecté)
export const setNearCat = v => (nearCat = v);
