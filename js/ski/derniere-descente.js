/*
 * Dernière descente idéale avant de rentrer.
 */
import { $, fmt, html, km, raw, toMin } from '../base/outils.js';
import { nowMin } from '../base/temps.js';
import { go } from '../ecrans/navigation.js';
import { LI, ME, ST } from '../etat.js';
import { nearK } from '../logique/reseau.js';
import { dijkstra, graphOr, placeNodes } from '../trajet/calcul.js';
import { summarize } from '../trajet/etapes.js';
import { routeCoords, routeView } from '../trajet/trace.js';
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
