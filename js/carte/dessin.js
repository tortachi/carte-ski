/*
 * Carte 2D : dessin des pistes, remontées et points dans le SVG, tracés et repères.
 */
import { PT, VIL } from '../base/constantes.js';
import { ecouter } from '../base/evenements.js';
import { $, html, svg, vp } from '../base/outils.js';
import { byId, done, filt, LI, mine, PI, PO, VH, VW, X0, Y0 } from '../etat.js';
import { k, scaleIcons } from './deplacement.js';
import { midOf, ORDER, pathOf } from './geometrie.js';
export let LABS = [];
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
// après un zoom ou un déplacement : masquer les étiquettes qui se chevauchent
ecouter('carte-bougee', declutter);
ecouter('mes-points', drawPoi);
