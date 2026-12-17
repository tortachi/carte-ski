/*
 * Carte 2D en SVG : dessin des pistes, remontées et points, fonds IGN par tuiles,
 * zoom et déplacement au doigt, étiquettes sans chevauchement, calques, fiche détail d'un élément.
 */
import { $, HOSTED, barW, fmt, html, key, km, nowMin, raw, save, svg, toast, vp } from './01-outils.js';
import {
  BB,
  CC,
  CN,
  GR,
  KX,
  KY,
  LINK,
  LNOTES,
  NOTES,
  PRIX_TXT,
  PRJ,
  PT,
  RESTO_PRIX,
  VIL,
  avisURL
} from './02-constantes.js';
import { SERV_T, SIDE } from './03-plan-officiel.js';
import { etatFiche } from './16-etat-pistes.js';
import {
  CX,
  CY,
  DAY,
  DONEAT,
  LI,
  ME,
  PI,
  PO,
  ST,
  VH,
  VW,
  X0,
  Y0,
  bgMode,
  byId,
  done,
  fav,
  filt,
  mine,
  persist,
  setBgMode,
  setMine
} from './04-etat.js';
import { LVN, drawArrows, fillPlaces, graphOr, pickAt, retLvl, routeNow, setPlaceFromItem } from './06-trajet.js';
import { itMode, renderIt, renderList, renderMe, showIt } from './07-vues.js';
import { T3 } from './08-vue-3d.js';
import { dayToggle, snowLine, todayStr } from './09-meteo-soleil.js';
import { gpsStop, gpx, openMe, renderTrk, showTrack, trkForget } from './10-gps.js';
import { go, renderCarnet } from './11-carnet.js';
import { focusSheet } from './12-aujourdhui.js';
/* ================= Dessin 2D ================= */
export const pathOf = segs =>
  segs
    .map(s => {
      let d = 'M' + s[0] + ' ' + s[1];
      for (let i = 2; i < s.length; i += 2) d += 'L' + s[i] + ' ' + s[i + 1];
      return d;
    })
    .join('');
const segLen = s => {
  let L = 0;
  for (let i = 2; i < s.length; i += 2) L += Math.hypot(s[i] - s[i - 2], s[i + 1] - s[i - 1]);
  return L;
};
export const midOf = segs => {
  const s = segs.reduce((a, b) => (segLen(b) > segLen(a) ? b : a));
  let h = segLen(s) / 2;
  for (let i = 2; i < s.length; i += 2) {
    const l = Math.hypot(s[i] - s[i - 2], s[i + 1] - s[i - 1]);
    if (h <= l) {
      const t = h / l;
      return [s[i - 2] + (s[i] - s[i - 2]) * t, s[i - 1] + (s[i + 1] - s[i - 1]) * t];
    }
    h -= l;
  }
  return [s[0], s[1]];
};
export const mainSeg = p => p.s.reduce((a, b) => (segLen(b) > segLen(a) ? b : a));
export const centerOf = it => (it.k === 'p' ? midOf(it.s) : it.k === 'l' ? midOf([it.s]) : [it.x, it.y]);
export const ORDER = { b: 1, v: 2, r: 3, n: 4, f: 5 };
let LABS = [];
export function draw() {
  const ps = [...PI].sort((a, b) => (a.n ? 1 : 0) - (b.n ? 1 : 0) || ORDER[a.c] - ORDER[b.c]);
  const pist = ps.map(p => {
    const d = pathOf(p.s);
    return html`<g class="piste p${p.c}" data-id="${p.id}"
      ><path class="case" d="${d}" /><path class="pz" d="${d}" /><path class="hit" d="${d}"
    /></g>`;
  });
  const lifts = LI.map(l => {
    if (l.hide) return '';
    const d = pathOf([l.s]);
    return html`<g class="lift" data-id="${l.id}"
      ><path class="lf${l.ap ? ' ap' : ''}" d="${d}" /><path class="hit" d="${d}"
    /></g>`;
  });
  LABS = [];
  PI.filter(p => p.n).forEach(p => {
    const [x, y] = midOf(p.s);
    LABS.push({
      x,
      y,
      t: p.n,
      cls: 'lbl p' + p.c,
      id: p.id,
      pr: { n: 55, r: 50, f: 44, b: 42, v: 38 }[p.c] + Math.min(10, p.L / 500),
      mz: p.L > 1500 || p.c === 'n' ? 2.2 : 4,
      dy: '-0.5em'
    });
  });
  LI.filter(l => l.t !== 'Tapis' && !l.hide).forEach(l => {
    const [x, y] = midOf([l.s]);
    const big = ['Télécabine', 'Téléphérique', 'Funiculaire'].includes(l.t);
    LABS.push({ x, y, t: l.n, cls: 'lbl lt lift', id: l.id, pr: big ? 60 : 35, mz: big ? 2.2 : 5, dy: '1.2em' });
  });
  PO.filter(o => o.t === 'pic' && o.n && o.x > X0 && o.x < X0 + VW && o.y > Y0 && o.y < Y0 + VH).forEach(o =>
    LABS.push({ x: o.x, y: o.y, t: o.n + (o.e ? ' ' + o.e : ''), cls: 'lbl pk', pr: 20, mz: 4, dy: '1.4em' })
  );
  VIL.forEach(([t, x, y]) => LABS.push({ x, y, t, cls: 'lbl v', pr: 100, mz: 0, dy: '0.35em', big: 1 }));
  const lab = LABS.map(
    (l, i) =>
      html`<text
        class="${l.cls} off"
        data-li="${i}"
        ${l.id && html` data-for="${l.id}"`}
        x="${l.x}"
        y="${l.y}"
        dy="${l.dy}"
        text-anchor="middle"
        >${l.t}</text
      >`
  );
  vp.innerHTML = html`<rect
      x="${X0 - 3000}"
      y="${Y0 - 3000}"
      width="${VW + 6000}"
      height="${VH + 6000}"
      fill="var(--snow)"
    /><g id="gBg"></g><g id="gSun"></g><g id="gP">${pist}</g><g id="gDone"></g><g id="gL">${lifts}</g><g id="gRoute"></g
    ><g id="gLab">${lab}</g><g id="gPoi"></g><g id="gTrk"></g><g id="gMe"></g>`;
  LABS.forEach((l, i) => (l.el = vp.querySelector(`[data-li="${i}"]`)));
  drawPoi();
  drawDone();
}
function poiG(o, cls) {
  const [c, t] =
    o.t === 'serv' ? ['#0e4a5c', o.sv.includes('wc') ? 'WC' : o.sv.includes('sec') ? '+' : 'i'] : PT[o.t] || PT.vue;
  const pk = o.t === 'pic';
  return html`<g class="poi ${cls}" data-id="${o.id}" transform="translate(${o.x} ${o.y})"
    ><g class="ic"
      >${pk ? html`<path d="M0-7L7 5H-7Z" fill="${c}" stroke="var(--snow)" stroke-width="1.5" /><circle r="12" fill="transparent" />` : html`<circle r="${t.length > 1 ? 10 : 8.5}" fill="${c}" /><text text-anchor="middle" y="3.5">${t}</text>`}</g
    ></g
  >`;
}
export function drawPoi() {
  $('#gPoi').innerHTML = html`${PO.filter(
    o => o.t !== 'pic' || (o.n && o.x > X0 && o.x < X0 + VW && o.y > Y0 && o.y < Y0 + VH)
  ).map(o => {
    let c = 'poi-' + o.t;
    if (o.t === 'serv') c += ' z3';
    else if (o.t === 'resto' && o.vil) c = 'poi-rvil z3';
    else if (o.t === 'banc' || o.t === 'abri' || o.t === 'pic') c += ' z3';
    else if (o.t === 'pique') c += ' z3';
    return poiG(o, c);
  })}${mine.map(o => poiG(o, 'poi-mine'))}`;
  scaleIcons();
}
export function drawDone() {
  $('#gDone').innerHTML =
    html`${PI.filter(p => done.has(p.id)).map(p => html`<path class="dn" d="${pathOf(p.s)}" />`)}`;
}

/* fond IGN */
export const NT = 4,
  HX = 7,
  HY = 6,
  HL0 = 6.86,
  HLA = 45.515,
  HD = 0.03,
  HDL = 0.021;
export const hLoaded = new Set();
let hiDone = false;
const bgImg = (f, lo0, lo1, la0, la1) => {
  const [x0, y0] = PRJ(lo0, la1),
    [x1, y1] = PRJ(lo1, la0);
  return html`<image
    href="fond/${f}.webp"
    x="${x0}"
    y="${y0}"
    width="${(x1 - x0).toFixed(1)}"
    height="${(y1 - y0).toFixed(1)}"
    preserveAspectRatio="none"
  />`;
};
export function drawBg() {
  const g = $('#gBg');
  hiDone = false;
  hLoaded.clear();
  g.setAttribute('class', 'bg-' + bgMode);
  svg.classList.toggle('photo', bgMode === 'ortho');
  if (X0 !== undefined) sizeText();
  g.innerHTML = html`${bgImg(bgMode + '_lo', BB[0], BB[1], BB[2], BB[3])}<g id="gHi"></g><g id="gHi2"></g
    ><g id="gWp"></g><g id="gWc"></g>`;
  wK.clear();
  hiBg();
  document.querySelectorAll('#bgSeg button').forEach(b => b.setAttribute('aria-pressed', b.dataset.bg === bgMode));
}
function viewRect() {
  const r = svg.getBoundingClientRect();
  const a = toSvg(r.left, r.top),
    b = toSvg(r.right, r.bottom);
  return [(a.x - tx) / k, (a.y - ty) / k, (b.x - tx) / k, (b.y - ty) / k];
}
function hiBg() {
  const eco = ST && ST.eco;
  wmts();
  if (!hiDone && k >= 1.8) {
    hiDone = true;
    const dlo = (BB[1] - BB[0]) / NT,
      dla = (BB[3] - BB[2]) / NT;
    const s = [];
    for (let i = 0; i < NT; i++)
      for (let j = 0; j < NT; j++)
        s.push(
          bgImg(`${bgMode}_${i}_${j}`, BB[0] + i * dlo, BB[0] + (i + 1) * dlo, BB[3] - (j + 1) * dla, BB[3] - j * dla)
        );
    $('#gHi').innerHTML = html`${s}`;
  }
  if (k < 3.2 || eco) return;
  const [vx0, vy0, vx1, vy1] = viewRect();
  const s = [];
  for (let i = 0; i < HX; i++)
    for (let j = 0; j < HY; j++) {
      const id = i + '_' + j;
      if (hLoaded.has(id)) continue;
      const lo0 = HL0 + i * HD,
        la1 = HLA - j * HDL;
      const [x0, y0] = PRJ(lo0, la1),
        [x1, y1] = PRJ(lo0 + HD, la1 - HDL);
      if (x1 < vx0 || x0 > vx1 || y1 < vy0 || y0 > vy1) continue;
      hLoaded.add(id);
      s.push(bgImg(`${bgMode}_h${i}_${j}`, lo0, lo0 + HD, la1 - HDL, la1));
    }
  if (s.length) $('#gHi2').insertAdjacentHTML('beforeend', html`${s}`);
}

/* tuiles IGN détaillées (WMTS, version installée, mises en cache par le service worker) */
const wK = new Set();
const WL = {
  plan: ['GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2', 'image/png'],
  ortho: ['ORTHOIMAGERY.ORTHOPHOTOS', 'image/jpeg'],
  cont: ['ELEVATION.CONTOUR.LINE', 'image/png']
};
export const wURL = (L, z, x, y) =>
  `https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=${WL[L][0]}&STYLE=normal&TILEMATRIXSET=PM&TILEMATRIX=${z}&TILECOL=${x}&TILEROW=${y}&FORMAT=${WL[L][1]}`;
export const t2lo = (x, z) => (x / 2 ** z) * 360 - 180,
  t2la = (y, z) => (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / 2 ** z))) * 180) / Math.PI;
export const lo2t = (lo, z) => Math.floor(((lo + 180) / 360) * 2 ** z),
  la2t = (la, z) => {
    const r = (la * Math.PI) / 180;
    return Math.floor(((1 - Math.asinh(Math.tan(r)) / Math.PI) / 2) * 2 ** z);
  };
export const PRJf = (lo, la) => [(lo - 6.85) * KX, (45.53 - la) * KY];
export function wmts() {
  const gp = $('#gWp'),
    gc = $('#gWc');
  if (!gp) return;
  if (!HOSTED || (ST && ST.eco) || k < 6) {
    if (wK.size) {
      gp.innerHTML = '';
      gc.innerHTML = '';
      wK.clear();
    }
    return;
  }
  const mc = (10 * unit()) / k;
  const zo = mc < 1.6 ? 18 : 17;
  const lays =
    bgMode === 'ortho'
      ? [['ortho', 17, gp], ...(zo > 17 ? [['ortho', 18, gp]] : [])]
      : [
          ['plan', 17, gp],
          ['cont', 17, gc]
        ];
  const [vx0, vy0, vx1, vy1] = viewRect();
  const lo0 = vx0 / KX + 6.85,
    lo1 = vx1 / KX + 6.85,
    laN = 45.53 - vy0 / KY,
    laS = 45.53 - vy1 / KY;
  const want = new Set();
  for (const [L, z, g] of lays) {
    const x0 = lo2t(lo0, z),
      x1 = lo2t(lo1, z),
      y0 = la2t(laN, z),
      y1 = la2t(laS, z);
    if ((x1 - x0 + 1) * (y1 - y0 + 1) > 140) continue;
    const h = [];
    for (let x = x0; x <= x1; x++)
      for (let y = y0; y <= y1; y++) {
        const kk = L + z + '/' + x + '/' + y;
        want.add(kk);
        if (wK.has(kk) || Date.now() - (wFail.get(kk) || 0) < 30000) continue;
        wK.add(kk);
        const [a, b] = PRJf(t2lo(x, z), t2la(y, z)),
          [c, d] = PRJf(t2lo(x + 1, z), t2la(y + 1, z));
        h.push(
          html`<image
            data-k="${kk}"
            href="${wURL(L, z, x, y)}"
            x="${a.toFixed(2)}"
            y="${b.toFixed(2)}"
            width="${(c - a + 0.05).toFixed(2)}"
            height="${(d - b + 0.05).toFixed(2)}"
            preserveAspectRatio="none"
          />`
        );
      }
    if (h.length) g.insertAdjacentHTML('beforeend', html`${h}`);
  }
  [gp, gc].forEach(g =>
    g.querySelectorAll('image').forEach(im => {
      if (!want.has(im.dataset.k)) {
        wK.delete(im.dataset.k);
        im.remove();
      }
    })
  );
}
// Tuile en échec (pas de réseau) : retirée, puis redemandée au prochain déplacement de la carte après 30 s,
// ou dès le retour du réseau. Avant, elle restait masquée tant qu'on ne quittait pas cette zone.
const wFail = new Map();
document.addEventListener(
  'error',
  e => {
    const t = e.target;
    if (t && t.dataset && t.dataset.k && t.parentNode && /^g(Wp|Wc)$/.test(t.parentNode.id)) {
      wFail.set(t.dataset.k, Date.now());
      wK.delete(t.dataset.k);
      t.remove();
    }
  },
  true
);
window.addEventListener('online', () => {
  wFail.clear();
  if (X0 !== undefined) wmts();
});
/* détail hors ligne : plan + courbes au niveau 17 le long des pistes et remontées */
export function offTiles() {
  const S = new Set(),
    N = 2 ** 17;
  // position en tuiles (avec la partie décimale) d'un point de la carte
  const fx = x => ((x / KX + 6.85 + 180) / 360) * N,
    fy = y => {
      const r = ((45.53 - y / KY) * Math.PI) / 180;
      return ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * N;
    };
  // toutes les tuiles que traverse chaque segment, coins compris (parcours de grille) : une remontée n'a que
  // deux points, parfois à 3 km l'un de l'autre, et une tuile du niveau 17 ne fait qu'environ 200 m de côté
  const seg = (ax, ay, bx, by) => {
    let x = Math.floor(ax),
      y = Math.floor(ay);
    const ex = Math.floor(bx),
      ey = Math.floor(by),
      dx = bx - ax,
      dy = by - ay,
      sx = Math.sign(dx),
      sy = Math.sign(dy),
      ddx = dx ? 1 / Math.abs(dx) : Infinity,
      ddy = dy ? 1 / Math.abs(dy) : Infinity;
    let tx2 = dx ? (sx > 0 ? x + 1 - ax : ax - x) * ddx : Infinity,
      ty2 = dy ? (sy > 0 ? y + 1 - ay : ay - y) * ddy : Infinity;
    S.add(x + '/' + y);
    for (let n = 0; (x !== ex || y !== ey) && n < 1000; n++) {
      if (tx2 < ty2) {
        tx2 += ddx;
        x += sx;
      } else {
        ty2 += ddy;
        y += sy;
      }
      S.add(x + '/' + y);
    }
  };
  const line = s => {
    S.add(Math.floor(fx(s[0])) + '/' + Math.floor(fy(s[1])));
    for (let i = 2; i < s.length; i += 2) seg(fx(s[i - 2]), fy(s[i - 1]), fx(s[i]), fy(s[i + 1]));
  };
  PI.forEach(p => p.s.forEach(line));
  LI.forEach(l => line(l.s));
  return [...S];
}
// où en est la carte détaillée hors ligne (aussi lu par « Prêt à partir ? » dans Aujourd'hui)
export async function offState() {
  const tot = offTiles().length * 2,
    c = await caches.open('tvi-tiles-pack'),
    have = (await c.keys()).length;
  return { have, tot, mo: Math.round(tot * 0.03), ok: have >= tot * 0.95, pc: Math.round((have / tot) * 100) };
}
export async function renderOff() {
  const b = $('#layOff');
  if (!HOSTED || !('caches' in window)) {
    b.hidden = true;
    return;
  }
  b.hidden = false;
  const { have, mo, ok, pc } = await offState();
  b.innerHTML = html`<h4>Carte détaillée hors ligne ${ok && html`<span class="small">✓ prête</span>`}</h4>
    <p class="small">Plan détaillé le long des pistes, sans réseau. À faire en wifi.</p>
    <div class="row nowrap">
      <button class="btn ${ok ? 'ghost' : 'acc'} f1" id="offDl">
        ${offBusy ? 'Téléchargement…' : ok ? 'Mettre à jour' : have ? `Reprendre (${pc} %)` : `Télécharger (${mo} Mo)`}</button
      >${have > 0 && !offBusy && html`<button class="btn ghost" id="offRm">Effacer</button>`}
    </div>
    <div class="offbar" ${have && !ok ? '' : raw(' hidden')} id="offBar"><i data-w="${pc}"></i></div>
    <div class="small" id="offP"></div>`;
  barW(b);
  $('#offDl').onclick = () => offDl();
  if ($('#offRm'))
    $('#offRm').onclick = async () => {
      if (offBusy) return;
      await caches.delete('tvi-tiles-pack');
      renderOff();
    };
}
export let offBusy = false;
export let OFF_TIMEOUT = 15000; // une tuile qui ne répond pas en 15 s est comptée en échec (réseau qui « pend »)
export async function offDl(tiles = offTiles()) {
  if (offBusy) return;
  offBusy = true;
  let ok = 0,
    ko = 0,
    full = false;
  try {
    try {
      if (navigator.storage && navigator.storage.persist) navigator.storage.persist();
    } catch (e) {}
    if ($('#offDl')) {
      $('#offDl').disabled = true;
      $('#offDl').textContent = 'Téléchargement…';
    }
    if ($('#offRm')) $('#offRm').disabled = true;
    const c = await caches.open('tvi-tiles-pack');
    const have = new Set((await c.keys()).map(r => r.url));
    const U = [];
    tiles.forEach(t => {
      const [x, y] = t.split('/');
      ['plan', 'cont'].forEach(L => {
        const u = wURL(L, 17, x, y);
        if (!have.has(u)) U.push(u);
      });
    });
    const n = U.length;
    const p = $('#offP');
    const job = async () => {
      while (U.length && !full) {
        const u = U.shift();
        const ab = new AbortController(),
          to = setTimeout(() => ab.abort(), OFF_TIMEOUT);
        try {
          // cache: 'no-store' : le service worker laisse passer la requête sans garder sa propre copie
          // (sinon chaque tuile était stockée deux fois)
          const r = await fetch(u, { mode: 'cors', cache: 'no-store', signal: ab.signal });
          if (r.ok) {
            await c.put(u, r);
            ok++;
          } else ko++;
        } catch (e) {
          if (e && e.name === 'QuotaExceededError') full = true;
          else ko++;
        } finally {
          clearTimeout(to);
        }
        if (p) p.textContent = ko ? `${ko} échec${ko > 1 ? 's' : ''}` : '';
        const bar = $('#offBar');
        if (bar) {
          bar.hidden = false;
          bar.firstChild.style.width = Math.round(((ok + ko) / (n || 1)) * 100) + '%';
        }
      }
    };
    await Promise.all([job(), job(), job(), job()]);
  } catch (e) {
    ko++;
  } finally {
    // quoi qu'il arrive, le bouton redevient utilisable (relancer ou effacer)
    offBusy = false;
  }
  toast(
    full
      ? 'Mémoire du téléphone pleine : téléchargement arrêté. Libérez de la place puis touchez Reprendre'
      : ko
        ? `Terminé avec ${ko} échec${ko > 1 ? 's' : ''} : touchez Reprendre avec un meilleur réseau`
        : 'Détail hors ligne enregistré'
  );
  renderOff();
}
$('#layBtn').addEventListener('click', () =>
  setTimeout(() => {
    if ($('#lay').classList.contains('on')) renderOff();
  }, 0)
);

/* ================= Zoom, déplacement, étiquettes ================= */
export let k = 1,
  tx = 0,
  ty = 0,
  raf = 0,
  dtm = 0;
export const unit = () => Math.max(VW / (svg.clientWidth || 1), VH / (svg.clientHeight || 1));
export function scaleIcons() {
  const s = `scale(${(unit() / k).toFixed(4)})`;
  vp.querySelectorAll('.ic').forEach(e => e.setAttribute('transform', s));
}
// Taille des étiquettes selon le zoom : variables CSS posées sur la carte (CSSOM, permis par la CSP ; une
// feuille <style> écrite par le script serait refusée sans 'unsafe-inline'). Règles dans css/app.css (.lbl).
function sizeText() {
  const u = unit() / k;
  const f = svg.classList.contains('photo') ? 1.6 : 1;
  svg.style.setProperty('--lf', (12 * u).toFixed(3) + 'px');
  svg.style.setProperty('--ls', (3.5 * u * f).toFixed(3) + 'px');
  svg.style.setProperty('--lfv', (17 * u).toFixed(3) + 'px');
  svg.style.setProperty('--lsv', (4 * u * f).toFixed(3) + 'px');
}
export function declutter() {
  const m = vp.getScreenCTM();
  if (!m) return;
  const r = svg.getBoundingClientRect();
  const hl = svg.classList.contains('hl');
  const placed = [];
  const order = LABS.map((l, i) => i).sort((a, b) => LABS[b].pr - LABS[a].pr);
  for (const i of order) {
    const l = LABS[i];
    let show = k >= l.mz && !(hl && l.id && !l.el.classList.contains('on'));
    if (show && l.id) {
      const f = l.id[0] === 'l' ? 'l' : (byId[l.id] || {}).c;
      if (f && !filt[f]) show = false;
    }
    if (show) {
      const sx = m.a * l.x + m.c * l.y + m.e,
        sy = m.b * l.x + m.d * l.y + m.f;
      const fs = l.big ? 17 : 12;
      const w = l.t.length * fs * 0.52 + 6,
        h = fs * 1.25;
      const oy = l.dy === '-0.5em' ? -fs * 0.9 : l.dy === '0.35em' ? 0 : fs * 1.1;
      const bx = [sx - w / 2, sy + oy - h / 2, sx + w / 2, sy + oy + h / 2];
      if (bx[2] < r.left - 20 || bx[0] > r.right + 20 || bx[3] < r.top - 20 || bx[1] > r.bottom + 20) show = false;
      else if (placed.some(p => !(bx[2] < p[0] || bx[0] > p[2] || bx[3] < p[1] || bx[1] > p[3]))) show = false;
      else placed.push(bx);
    }
    if (l.el.classList.contains('off') === show) l.el.classList.toggle('off', !show);
  }
}
export const apply = () => {
  vp.setAttribute('transform', `translate(${tx} ${ty}) scale(${k})`);
  if (!raf)
    raf = requestAnimationFrame(() => {
      raf = 0;
      svg.classList.toggle('k3', k >= 3.2 && k < 7);
      svg.classList.toggle('k4', k >= 7);
      scaleIcons();
      sizeText();
    });
  clearTimeout(dtm);
  dtm = setTimeout(() => {
    declutter();
    hiBg();
    drawArrows();
  }, 120);
};
const toSvg = (cx, cy) => {
  const pt = svg.createSVGPoint();
  pt.x = cx;
  pt.y = cy;
  return pt.matrixTransform(svg.getScreenCTM().inverse());
};
export let userMoved = 0;
const zoomAt = (px, py, f) => {
  const nk = Math.min(HOSTED ? 40 : 14, Math.max(0.8, k * f));
  tx = px - ((px - tx) * nk) / k;
  ty = py - ((py - ty) * nk) / k;
  k = nk;
  apply();
};
const fit = () => {
  k = 1;
  tx = 0;
  ty = 0;
  apply();
};
export const focusOn = (x, y, z = 4.5) => {
  k = z;
  tx = CX - x * k;
  ty = CY - y * k;
  apply();
};
export function fitBox(a, b, c, d) {
  const z = Math.min(9, 0.8 * Math.min(VW / Math.max(c - a, 30), VH / Math.max(d - b, 30)));
  focusOn((a + c) / 2, (b + d) / 2, z);
}
const ptrs = new Map();
export let start = null,
  downT = null,
  moved = 0,
  pinch = null;
svg.addEventListener('pointerdown', e => {
  ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (ptrs.size === 1) {
    start = { x: e.clientX, y: e.clientY, tx, ty };
    downT = e.target;
    moved = 0;
  } else if (ptrs.size === 2) {
    const [a, b] = [...ptrs.values()];
    pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), k };
  }
});
window.addEventListener('pointermove', e => {
  if (!ptrs.has(e.pointerId)) return;
  ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (ptrs.size === 2 && pinch) {
    const [a, b] = [...ptrs.values()];
    const d = Math.hypot(a.x - b.x, a.y - b.y);
    const m = toSvg((a.x + b.x) / 2, (a.y + b.y) / 2);
    zoomAt(m.x, m.y, (pinch.k * d) / pinch.d / k);
    moved = 99;
    userMoved = Date.now();
  } else if (ptrs.size === 1 && start) {
    moved = Math.max(moved, Math.hypot(e.clientX - start.x, e.clientY - start.y));
    if (moved > 6) {
      userMoved = Date.now();
      const p0 = toSvg(start.x, start.y),
        p1 = toSvg(e.clientX, e.clientY);
      tx = start.tx + p1.x - p0.x;
      ty = start.ty + p1.y - p0.y;
      apply();
    }
  }
});
const up = e => {
  if (!ptrs.has(e.pointerId)) return;
  ptrs.delete(e.pointerId);
  if (ptrs.size < 2) pinch = null;
  if (ptrs.size === 0) {
    if (moved <= 6 && start) tap(e);
    start = null;
  } else {
    const r = [...ptrs.values()][0];
    start = { x: r.x, y: r.y, tx, ty };
    moved = 99;
  }
};
window.addEventListener('pointerup', up);
window.addEventListener('pointercancel', e => {
  ptrs.delete(e.pointerId);
  start = null;
  pinch = null;
});
svg.addEventListener(
  'wheel',
  e => {
    e.preventDefault();
    const p = toSvg(e.clientX, e.clientY);
    zoomAt(p.x, p.y, e.deltaY < 0 ? 1.2 : 1 / 1.2);
  },
  { passive: false }
);
export const zc = () => {
  const r = svg.getBoundingClientRect();
  return toSvg(r.left + r.width / 2, r.top + r.height / 2);
};
$('#zin').onclick = () => {
  const c = zc();
  zoomAt(c.x, c.y, 1.6);
};
$('#zout').onclick = () => {
  const c = zc();
  zoomAt(c.x, c.y, 1 / 1.6);
};
$('#zfit').onclick = fit;
new ResizeObserver(() => {
  if (X0 !== undefined) apply();
}).observe(svg);

export let addMode = false,
  pending = null,
  pickMode = null;
function worldOf(e) {
  const p = toSvg(e.clientX, e.clientY);
  return { x: +((p.x - tx) / k).toFixed(1), y: +((p.y - ty) / k).toFixed(1) };
}
export function tap(e) {
  if (pickMode) {
    const w = worldOf(e);
    pickAt(pickMode, w.x, w.y);
    return;
  }
  if (addMode) {
    pending = worldOf(e);
    $('#pName').value = '';
    $('#dlgAdd').classList.add('on');
    $('#pName').focus();
    return;
  }
  $('#lay').classList.remove('on');
  if (downT && downT.closest && downT.closest('#gMe')) {
    openMe();
    return;
  }
  const g = downT && downT.closest && downT.closest('[data-id]');
  if (g) openSheet(g.dataset.id);
  else closeSheet();
}
const setAdd = v => {
  addMode = v;
  $('#addBtn').setAttribute('aria-pressed', v);
  $('#addBtn').textContent = v ? 'Touchez la carte…' : '+ Mon point';
};
$('#addBtn').onclick = () => {
  setAdd(!addMode);
  closeSheet();
};
$('#fAdd').addEventListener('submit', e => {
  e.preventDefault();
  const n = $('#pName').value.trim();
  if (!n || !pending) return;
  mine.push({
    id: 'm' + Date.now(),
    n,
    t: $('#pType').value,
    x: pending.x,
    y: pending.y,
    own: 1,
    ts: new Date().toLocaleDateString('fr-FR')
  });
  persist();
  drawPoi();
  renderMe();
  fillPlaces();
  $('#dlgAdd').classList.remove('on');
  setAdd(false);
});
$('#pCancel').onclick = () => $('#dlgAdd').classList.remove('on');
// boîte fermée sans valider (Annuler, Échap, « retour ») : on sort aussi du mode ajout, sinon le toucher
// suivant sur la carte rouvrait la boîte
new MutationObserver(() => {
  if (!$('#dlgAdd').classList.contains('on') && addMode) setAdd(false);
}).observe($('#dlgAdd'), { attributes: true, attributeFilter: ['class'] });

/* ================= Calques ================= */
const FP = [
  ['v', 'Vertes', 'var(--v)'],
  ['b', 'Bleues', 'var(--b)'],
  ['r', 'Rouges', 'var(--r)'],
  ['n', 'Noires', '#111'],
  ['f', 'Hors-piste & naturides', '#555']
];
const FO = [
  ['l', 'Remontées', 'var(--lift)'],
  ['resto', 'Restos piste', '#8a3ffc'],
  ['rvil', 'Restos village', '#b48cff'],
  ['pique', 'Pique-nique', '#2e7d32'],
  ['vue', 'Points de vue', '#0e8a7e'],
  ['serv', 'WC, secours, infos', '#0e4a5c'],
  ['mine', 'Mes points', '#c2185b']
];
export function renderLayers() {
  const ch = a =>
    html`${a.map(([f, n]) => html`<button class="chip" data-f="${f}" aria-pressed="${!!filt[f]}"><i class="k-${f}"></i>${n}</button>`)}`;
  $('#chP').innerHTML = ch(FP);
  $('#chO').innerHTML = ch(FO);
  [...FP, ...FO].forEach(([f]) => svg.classList.toggle('hide-' + f, !filt[f]));
  const lbl = a => (a.some(([f]) => !filt[f]) ? 'tout afficher' : 'tout masquer');
  document.querySelectorAll('#lay [data-grp]').forEach(b => (b.textContent = lbl(b.dataset.grp === 'P' ? FP : FO)));
  if (T3) T3.paint();
  const off = [...FP, ...FO].filter(([f]) => !filt[f]).length;
  $('#layBtn').textContent = off ? `Calques · ${off} masqué${off > 1 ? 's' : ''}` : 'Calques';
  declutter();
}
$('#layBtn').onclick = () => {
  $('#lay').classList.toggle('on');
  closeSheet();
};
$('#lay').addEventListener('click', e => {
  const a = e.target.closest('[data-grp]');
  if (a) {
    const L = a.dataset.grp === 'P' ? FP : FO;
    const v = L.some(([f]) => !filt[f]) ? 1 : 0;
    L.forEach(([f]) => (filt[f] = v));
    save('tvi3.filt', filt);
    renderLayers();
    return;
  }
  const b = e.target.closest('[data-f]');
  if (b) {
    filt[b.dataset.f] = filt[b.dataset.f] ? 0 : 1;
    save('tvi3.filt', filt);
    renderLayers();
    return;
  }
  const g = e.target.closest('[data-bg]');
  if (g) {
    setBgMode(g.dataset.bg);
    save('tvi3.bg', bgMode);
    drawBg();
  }
});

/* ================= Fiche détail ================= */
let selEl = null;
export const findItem = id =>
  byId[id] ||
  (() => {
    const m = mine.find(m => m.id === id);
    return m && { ...m, k: 'o', own: 1 };
  })();
function favBtn(id) {
  return html`<button class="btn ghost" data-act="fav" data-id="${id}">
    ${fav.has(id) ? '★ Favori' : '☆ Favori'}
  </button>`;
}
// Même disposition pour toutes les fiches : « Y aller », puis les 2 actions propres à l'élément,
// le reste (favori d'une piste, partir d'ici, envoyer) sous « Plus… »
function sheetActs(id, main) {
  const vis = [html`<button class="btn acc" data-act="goto" data-id="${id}">Y aller</button>`, ...main.slice(0, 2)],
    more = [
      ...main.slice(2),
      html`<button class="btn ghost" data-act="from" data-id="${id}">Partir d'ici</button>`,
      html`<button class="btn ghost" data-tact="rdv" data-id="${id}">Envoyer à l'autre</button>`
    ];
  return html`<div class="row">
    ${vis}
    <details class="plus">
      <summary class="btn ghost">Plus…</summary>
      <div class="row">${more}</div>
    </details>
  </div>`;
}
function profSvg(p) {
  const z = p.pr;
  if (!z || z.length < 2) return '';
  const mx = Math.max(...z),
    mn = Math.min(...z),
    W = 300,
    H = 70,
    pad = 4;
  const sx = i => pad + (i * (W - 2 * pad)) / (z.length - 1),
    sy = v => pad + ((mx - v) / (mx - mn || 1)) * (H - 2 * pad - 12);
  const pts = z.map((v, i) => sx(i).toFixed(1) + ',' + sy(v).toFixed(1)).join(' ');
  return html`<svg class="prof" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-label="Profil de la piste">
    <polygon
      points="${pad},${H - 12} ${pts} ${W - pad},${H - 12}"
      fill="${p.c === 'n' ? 'currentColor' : CC[p.c]}"
      opacity=".18"
    />
    <polyline
      points="${pts}"
      fill="none"
      stroke="${p.c === 'n' ? 'currentColor' : CC[p.c]}"
      stroke-width="2.5"
      vector-effect="non-scaling-stroke"
    />
    <text x="${pad}" y="${H - 1}" font-size="10" fill="currentColor" opacity=".6">
      Profil sur le relief IGN${p.s.length > 1 && ' · plus long tronçon, ' + km(p.pL)}
    </text>
  </svg>`;
}
const liftClose = l => (LINK.has(key(l.n)) ? ST.link : ST.close);
// état du jour d'après le bulletin des pistes (js/16-etat-pistes.js), s'il en parle
const etatLigne = it => {
  const e = etatFiche(it);
  return e && html`<p class="etatp ${e.cls}"><b>${e.txt}</b> <small>(${e.src})</small></p>`;
};
/* Fiche détail : une fonction par sorte d'élément (piste, remontée, point), chacune renvoie son HTML */
function sheetPiste(it, id) {
  const nt = NOTES[key(it.n)],
    note = nt
      ? html`<p class="note">${nt}</p>`
      : it.c === 'f' &&
        html`<p class="note">Itinéraire balisé non damé ou hors-piste : vérifier les conditions et l'équipement.</p>`;
  const acts = [
    html`<button class="btn ghost" data-act="done" data-id="${id}" aria-pressed="${done.has(id)}">
      ${done.has(id) ? '✓ Faite' : 'Marquer faite'}
    </button>`,
    it.n &&
      html`<button class="btn ghost" data-act="dayadd" data-id="${id}">
        ${DAY.list.includes(id) ? '✓ Dans ma journée' : '+ Ma journée'}
      </button>`,
    favBtn(id)
  ].filter(Boolean);
  return html`<h3><span class="badge k-${it.c}">${CN[it.c]}</span>${it.n || 'Piste sans nom'}</h3>
    <div class="kv4">
      <div><b>${km(it.L)}</b>longueur</div>
      <div><b>${it.dz} m</b>dénivelé</div>
      <div><b>${it.avg} %</b>pente moy.</div>
      <div><b>${it.max} %</b>pente max</div>
    </div>
    <div class="meta">
      De ${it.top} m à ${it.bot}
      m${it.g && GR[it.g] && ' · ' + GR[it.g]}${!it.n && " · nom absent d'OSM"}${it.s.length > 1 && ' · ' + it.s.length + ' tronçons'}
    </div>
    ${etatLigne(it)}${profSvg(it)}${note}${snowLine(it)}${sheetActs(id, acts)}`;
}
function sheetLift(it, id) {
  const tr = it.L / it.v / 60;
  const warns = [
    it.hard && 'Téléski difficile (bons skieurs)',
    it.last && 'Dernière remontée de retour vers ' + SIDE[it.last] + ' : ne la ratez pas',
    it.beg && 'Conseillée aux débutants pour rentrer à ' + SIDE[it.beg]
  ].filter(Boolean);
  const serv =
    it.sv &&
    html`<p class="note">
      ${it.sv.t && html`<b>Au sommet</b> : ${it.sv.t.map(c => SERV_T[c]).join(', ')}<br />`}${it.sv.b && html`<b>Au départ</b> : ${it.sv.b.map(c => SERV_T[c]).join(', ')}`}
    </p>`;
  // retour vers la maison depuis le sommet : calculé après l'affichage de la fiche
  graphOr().then(G => {
    const el = $('#liftRet');
    if (!G || !el || !G.lift[it.i]) return;
    const L = retLvl(G, G.lift[it.i][1]);
    if (L > ST.lvl)
      el.innerHTML = html`<div class="warn">
        ${L > 3 ? 'Au sommet, aucune piste ne ramène à la maison : redescente en remontée.' : 'Au sommet, le retour vers la maison demande le niveau ' + LVN[L] + " (d'après les tracés OSM)."}
      </div>`;
  });
  return html`<h3><span class="badge bg-head">${it.t}</span>${it.n}</h3>
    <div class="kv4">
      <div><b>+${it.top - it.bot} m</b>montée</div>
      <div><b>${km(it.L)}</b>longueur</div>
      <div><b>${Math.max(1, Math.round(tr))} min</b>trajet</div>
      <div><b>${liftClose(it)}</b>fermeture*</div>
    </div>
    <div class="meta">De ${it.bot} m à ${it.top} m${it.o && ' · ' + it.o + ' places'}</div>
    ${etatLigne(it)}
    <p class="note">
      ${it.ap && 'Funiculaire souterrain : tracé approximatif. '}${LNOTES[key(it.n)] || ''}
      <span class="small"
        >*${etatFiche(it)?.hor ? "Réglage de Séjour › Réglages ; le calcul de trajet suit l'horaire du bulletin ci-dessus" : 'Heure indicative, réglable dans Séjour › Réglages'}.</span
      >
    </p>
    ${warns.map(t => html`<div class="bg-snowink warn">${t}</div>`)}${serv}
    <div id="liftRet"></div>
    ${sheetActs(id, [favBtn(id)])}`;
}
function sheetPoi(it, id) {
  const pt = PT[it.t] ? it.t : 'vue',
    tn = PT[pt][2];
  const info = [
    it.e && it.e + ' m',
    it.op && 'Horaires : ' + it.op,
    it.cu && 'Cuisine : ' + it.cu.replace(/;/g, ', '),
    it.t === 'resto' && it.n && RESTO_PRIX[key(it.n)] && 'Prix indicatif : ' + PRIX_TXT[RESTO_PRIX[key(it.n)]],
    it.ph && 'Tél. ' + it.ph,
    it.t === 'banc' && it.ba === 'yes' && 'avec dossier',
    it.ts && 'Ajouté le ' + it.ts
  ]
    .filter(Boolean)
    .join(' · ');
  return html`<h3><span class="badge pt-${pt}">${tn}</span>${it.n || tn}</h3>
    ${info && html`<div class="meta">${info}</div>`}${it.nt && html`<p class="note">${it.nt}</p>`}${it.we && /^https?:\/\//i.test(it.we) && html`<p class="note"><a href="${it.we}" target="_blank" rel="noopener">Site web</a></p>`}${it.t === 'resto' && it.n && html`<p class="note"><a href="${avisURL(it)}" target="_blank" rel="noopener">Voir les avis (Google Maps)</a></p>`}${
      it.sv &&
      html`<p class="note">${it.sv.map(c => SERV_T[c]).join(' · ')}</p>
        <p class="small">D'après le plan officiel 2026-27.</p>`
    }${it.t === 'pique' && !it.own && html`<p class="note">Table ou aire de pique-nique référencée dans OpenStreetMap.</p>`}
    ${sheetActs(id, [it.own ? html`<button class="btn ghost" data-act="del" data-id="${id}">Supprimer</button>` : favBtn(id)])}`;
}
export function openSheet(id) {
  const it = findItem(id);
  if (!it) return;
  $('#lay').classList.remove('on');
  if (selEl) selEl.classList.remove('sel');
  selEl = vp.querySelector(`[data-id="${CSS.escape(id)}"]`);
  if (selEl && it.k !== 'o') selEl.classList.add('sel');
  const h = it.k === 'p' ? sheetPiste(it, id) : it.k === 'l' ? sheetLift(it, id) : sheetPoi(it, id);
  // « Plus… » reste ouvert quand la fiche se redessine (favori, journée…)
  const more = $('#sheet').classList.contains('on') && $('#sheet').dataset.id === id && $('#sheetBody .plus[open]');
  $('#sheetBody').innerHTML = h;
  $('#sheet').dataset.id = id;
  if (more && $('#sheetBody .plus')) $('#sheetBody .plus').open = true;
  $('#sheet').classList.add('on');
}
export function closeSheet() {
  if (T3 && T3.sel) T3.select(null);
  $('#sheet').classList.remove('on');
  $('#sheet').style.transform = '';
  if (selEl) selEl.classList.remove('sel');
  selEl = null;
}
// glisser vers le bas pour fermer
{
  let y0 = null;
  const g = $('#grab'),
    sh = $('#sheet');
  g.addEventListener('pointerdown', e => {
    y0 = e.clientY;
    g.setPointerCapture(e.pointerId);
    sh.style.transition = 'none';
  });
  g.addEventListener('pointermove', e => {
    if (y0 === null) return;
    const dy = Math.max(0, e.clientY - y0);
    sh.style.transform = `translateY(${dy}px)`;
  });
  const end = e => {
    if (y0 === null) return;
    const dy = e.clientY - y0;
    y0 = null;
    sh.style.transition = '';
    sh.style.transform = '';
    if (dy > 50 || Math.abs(dy) < 4) closeSheet();
  };
  g.addEventListener('pointerup', end);
  g.addEventListener('pointercancel', end);
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]');
  if (!b) return;
  const id = b.dataset.id,
    a = b.dataset.act;
  if (b.tagName === 'A') e.preventDefault();
  if (a === 'done') {
    if (done.has(id)) {
      done.delete(id);
      delete DONEAT[id];
    } else {
      done.add(id);
      DONEAT[id] = todayStr();
    }
    save('tvi3.doneAt', DONEAT);
  } else if (a === 'fav') {
    fav.has(id) ? fav.delete(id) : fav.add(id);
  } else if (a === 'del') {
    setMine(mine.filter(m => m.id !== id));
    closeSheet();
    drawPoi();
    fillPlaces();
  } else if (a === 'show') {
    const it = findItem(id);
    if (!it) {
      toast('Élément introuvable');
      return;
    }
    go('vMap');
    if (it) {
      const [x, y] = centerOf(it);
      focusSheet(x, y);
      openSheet(id);
    }
    return;
  } else if (a === 'it') {
    showIt(id);
    return;
  } else if (a === 'dayadd') {
    dayToggle(id);
    if ($('#sheet').classList.contains('on')) openSheet(id);
    return;
  } else if (a === 'dayrm') {
    dayToggle(id);
    return;
  } else if (a === 'mesave') {
    if (ME) {
      mine.push({
        id: 'm' + Date.now(),
        n: 'Point GPS ' + fmt(nowMin()),
        t: 'rdv',
        x: ME.x,
        y: ME.y,
        own: 1,
        ts: new Date().toLocaleDateString('fr-FR')
      });
      persist();
      drawPoi();
      renderMe();
      fillPlaces();
      toast('Point ajouté à vos points');
    }
    return;
  } else if (a === 'gpsoff') {
    gpsStop();
    closeSheet();
    toast('GPS arrêté');
    return;
  } else if (a === 'trkview') {
    showTrack(id);
    return;
  } else if (a === 'trkgpx') {
    gpx(id);
    return;
  } else if (a === 'trkdel') {
    trkForget(id);
    try {
      localStorage.removeItem('tvi3.trk.' + id);
    } catch (e) {}
    renderTrk();
    renderCarnet();
    $('#gTrk').innerHTML = '';
    toast('Trace supprimée');
    return;
  } else if (a === 'cshow') {
    const it = findItem(id);
    if (!it) return;
    go('vMap');
    const [x, y] = centerOf(it);
    focusSheet(x, y);
    openSheet(id);
    return;
  } else if (a === 'goto' || a === 'from') {
    setPlaceFromItem(a === 'goto' ? 'to' : 'from', id);
    go('vToday');
    itMode('A');
    routeNow();
    return;
  }
  persist();
  drawDone();
  renderList();
  renderMe();
  renderIt();
  if ($('#vMe').classList.contains('on')) renderCarnet();
  if (a !== 'del' && $('#sheet').classList.contains('on')) openSheet(id);
});

// modifiées depuis d'autres fichiers (un import ne peut pas être réaffecté)
export const setPickMode = v => (pickMode = v);
export const setTy = v => (ty = v);
export const setOFF_TIMEOUT = v => (OFF_TIMEOUT = v); // pour les tests
