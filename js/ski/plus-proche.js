/*
 * « Le plus proche » : restaurant, toilettes, remontée… autour de soi.
 */
import { $, dur, fmt, html, km, raw, svg, vp } from '../base/outils.js';
import { nowMin } from '../base/temps.js';
import { itMode } from '../ecrans/idees.js';
import { go, quandEcran } from '../ecrans/navigation.js';
import { findItem, ME, PO, ST, VH, VW, X0, Y0 } from '../etat.js';
import { nearK } from '../logique/reseau.js';
import { dijkstra, graphOr, NOGR } from '../trajet/calcul.js';
import { setDep, setPlaceFromItem } from '../trajet/lieux.js';
import { routeNow } from '../trajet/resultat.js';
import { lastRoute, showRoute } from '../trajet/trace.js';
/*
 * Le plus proche, dernière descente idéale, planning des 7 jours, mode gants,
 * mise à jour forcée, puis démarrage de l'appli (chargement de data.json et init()).
 */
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

// modifiées depuis d'autres fichiers (un import ne peut pas être réaffecté)
export const setNearCat = v => (nearCat = v);
quandEcran('vList', () => nearCat && renderNear());
