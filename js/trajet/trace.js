/*
 * Trajet sur la carte : ligne orange, flèches, bandeau et liste des étapes.
 */
import { CC, CN } from '../base/constantes.js';
import { ecouter } from '../base/evenements.js';
import { $, dur, fmt, html, km, svg } from '../base/outils.js';
import { fitBox, k, scaleIcons, unit } from '../carte/deplacement.js';
import { pathOf } from '../carte/geometrie.js';
import { go } from '../ecrans/navigation.js';
import { ST, T3 } from '../etat.js';
import { sunOff } from '../meteo/soleil-neige.js';
import { busGeo } from './navettes.js';
export function routeCoords(L) {
  const { G, R } = L;
  const segs = [];
  let cur = [];
  for (const j of R.path) {
    const a = G.fr[j],
      b = G.to[j];
    // navette et train : à part (pointillés), le long de la route en passant par les arrêts
    const bus = G.ty[j] === 4 || G.ty[j] === 6;
    if (cur.length && !!cur.bus !== bus) {
      segs.push(cur);
      cur = [];
    }
    if (!cur.length) {
      cur.push(G.X[2 * a], G.X[2 * a + 1]);
      cur.bus = bus;
    }
    if (bus) cur.push(...busGeo(G, a, b).slice(2));
    else cur.push(G.X[2 * b], G.X[2 * b + 1]);
  }
  if (cur.length) segs.push(cur);
  return segs;
}
export let ROUTE = null;
export function drawRoute(segs, marks) {
  ROUTE = { segs, marks: marks || [] };
  const d = pathOf(segs.filter(s => !s.bus)),
    db = pathOf(segs.filter(s => s.bus));
  $('#gRoute').innerHTML = html`<path class="rt0" d="${d}" /><path
      class="rt1"
      d="${d}"
    />${db ? html`<path class="rtb0" d="${db}" /><path class="rtb" d="${db}" />` : ''}<g id="gArr"></g
    ><g id="gStep"></g>${(marks || []).map(
      m =>
        html`<g transform="translate(${m.x} ${m.y})"
          ><g class="ic"
            ><circle r="10" fill="${m.c || '#fff'}" stroke="#ff8a00" stroke-width="3" /><text
              class="num${m.tc === '#fff' ? ' w' : ''}"
              text-anchor="middle"
              y="4"
              >${m.t}</text
            ></g
          ></g
        >`
    )}`;
  scaleIcons();
  drawArrows();
}
export function drawArrows() {
  const g = $('#gArr');
  if (!g || !ROUTE || !svg.clientWidth) return;
  const sp = Math.max(1, (70 * unit()) / k);
  const h = [];
  let na = 0;
  for (const s of ROUTE.segs) {
    let acc = sp * 0.5;
    for (let i = 2; i < s.length; i += 2) {
      const x0 = s[i - 2],
        y0 = s[i - 1],
        x1 = s[i],
        y1 = s[i + 1];
      const L = Math.hypot(x1 - x0, y1 - y0);
      if (!L) continue;
      let t = acc;
      while (t < L) {
        const x = x0 + ((x1 - x0) * t) / L,
          y = y0 + ((y1 - y0) * t) / L;
        if (++na > 1500) break;
        h.push(
          html`<g
            class="arr"
            transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${((Math.atan2(y1 - y0, x1 - x0) * 180) / Math.PI).toFixed(0)})"
            ><g class="ic"><path d="M-3.5-4.5L1.5 0L-3.5 4.5" /></g
          ></g>`
        );
        t += sp;
      }
      acc = t - L;
    }
  }
  g.innerHTML = html`${h}`;
  scaleIcons();
}
export let ROUTEV = null;
const stepKm = s => {
  const p = s.pts || [];
  let L = 0;
  for (let i = 2; i < p.length; i += 2) L += Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]);
  return L * 10;
};
// [couleur, texte, classe de couleur] de la pastille d'une étape
const stepIco = s => {
  if (s.kind === 'l') return ['var(--head)', s.up ? '↑' : '↓', 'bg-head'];
  if (s.kind === 'bus') return ['#6d8b74', 'Bus', 'bg-bus'];
  if (s.kind === 'R') return ['#8a3ffc', 'R', 'bg-resto'];
  if (s.kind === 'H') return ['var(--head)', '⌂', 'bg-head'];
  return [CC[s.c] || '#888', '', CC[s.c] ? 'k-' + s.c : 'k-x'];
};
// petite ligne sous le nom d'une étape : couleur et longueur d'une piste, longueur d'une remontée, ou précision
const stepSub = (s, kmv) => {
  if (s.kind === 'p' && s.c) return html`<small>${CN[s.c]}${kmv ? ' · ' + km(kmv) : ''}</small>`;
  if (s.kind === 'l' && kmv) return html`<small>${km(kmv)}</small>`;
  if (s.sub) return html`<small>${s.sub}</small>`;
  return '';
};
export function routeView(o) {
  ROUTEV = o;
  const marks = [...(o.marks || [])];
  if (o.num) {
    o.steps.forEach((s, i) => {
      if (!s.pts || s.pts.length < 2) return;
      const [c] = stepIco(s);
      marks.push({ x: s.pts[0], y: s.pts[1], t: String(i + 1), c: c.startsWith('var') ? '#0e4a5c' : c, tc: '#fff' });
    });
  }
  drawRoute(o.segs, marks);
  svg.classList.remove('hl');
  sunOff && sunOff();
  $('#bannerTxt').textContent = o.title;
  $('#bannerSub').textContent = o.sub || '';
  $('#banner').classList.add('on');
  $('#bannerSt').hidden = !o.steps.length;
  $('#bannerFly').hidden = !!ST.eco || !o.steps.some(s => s.pts && s.pts.length >= 4);
  $('#rSteps').innerHTML = html`<ol>
    ${o.steps.map((s, i) => {
      const [, t, cls] = stepIco(s);
      const kmv = s.kind === 'p' || s.kind === 'l' ? stepKm(s) : 0;
      const sec = s.sec || 0;
      return html`<li data-st="${i}" tabindex="0" role="button">
        <span class="n ${cls}">${o.num ? i + 1 : t || ''}</span><span>${s.lab}${stepSub(s, kmv)}</span
        ><span class="t">${s.h ? s.h : sec ? Math.max(1, Math.round(sec / 60)) + ' min' : ''}</span>
      </li>`;
    })}
  </ol>`;
  $('#rSteps').classList.remove('on');
  $('#bannerSt').textContent = 'Étapes';
  go('vMap');
  let a = 1e9,
    b = 1e9,
    c = -1e9,
    e = -1e9;
  o.segs.forEach(s => {
    for (let i = 0; i < s.length; i += 2) {
      a = Math.min(a, s[i]);
      c = Math.max(c, s[i]);
      b = Math.min(b, s[i + 1]);
      e = Math.max(e, s[i + 1]);
    }
  });
  fitBox(a, b, c, e);
  if (T3) T3.paint();
}
$('#bannerSt').onclick = () => {
  const on = $('#rSteps').classList.toggle('on');
  $('#bannerSt').textContent = on ? 'Masquer' : 'Étapes';
};
$('#rSteps').addEventListener('click', e => {
  const li = e.target.closest('[data-st]');
  if (!li || !ROUTEV) return;
  const s = ROUTEV.steps[+li.dataset.st];
  if (!s.pts || s.pts.length < 2) return;
  $('#gStep').innerHTML = html`<path class="rtS" d="${pathOf([s.pts])}" />`;
  let a = 1e9,
    b = 1e9,
    c = -1e9,
    d = -1e9;
  for (let i = 0; i < s.pts.length; i += 2) {
    a = Math.min(a, s.pts[i]);
    c = Math.max(c, s.pts[i]);
    b = Math.min(b, s.pts[i + 1]);
    d = Math.max(d, s.pts[i + 1]);
  }
  const m = Math.max(c - a, d - b) * 0.25 + 15;
  fitBox(a - m, b - m, c + m, d + m);
  $('#rSteps').classList.remove('on');
  $('#bannerSt').textContent = 'Étapes';
});
export function showRoute() {
  if (!lastRoute) return;
  const { R, S } = lastRoute;
  const liftL = S.steps.filter(s => s.kind === 'l').reduce((a, s) => a + stepKm(s), 0);
  routeView({
    title: `${$('#rFrom').selectedOptions[0]?.text || ''} → ${$('#rTo').selectedOptions[0]?.text || ''}`,
    sub: `${dur(R.t)} · arrivée ${fmt(R.dep + R.t / 60)} · ${km(S.ski)} de pistes${liftL ? ' + ' + km(liftL) + ' en remontée' : ''} · ${Math.round(S.desc)} m D-`,
    segs: routeCoords(lastRoute),
    steps: S.steps,
    num: true
  });
}
export function clearRoute() {
  $('#gRoute').innerHTML = '';
  ROUTE = null;
  ROUTEV = null;
  $('#rSteps').classList.remove('on');
  if (T3) T3.paint();
}

// modifiées depuis d'autres fichiers (un import ne peut pas être réaffecté)
export const setROUTE = v => (ROUTE = v);
export const setROUTEV = v => (ROUTEV = v);
export let lastRoute = null;
export const setLastRoute = v => (lastRoute = v);
ecouter('carte-bougee', drawArrows);
