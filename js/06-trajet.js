/*
 * Calcul d'itinéraire sur le réseau de graph.json.
 * Format du réseau (après graph()) : G.N nœuds, G.X = coordonnées [x0,y0,x1,y1…], G.Z = altitudes,
 * arêtes en tableaux compacts (G.off = début des arêtes de chaque nœud, G.to = arrivée, G.fr = départ,
 * G.ty = type, G.rf = référence, G.ln = longueur en mètres).
 * Types d'arêtes : 0 piste, 1 montée en remontée, 2 passage à pied, 3 descente en remontée,
 * 4 navette (rf = minutes), 5 piste à pied ou en poussant, 6 train violet (rf = sens).
 * dijkstra() cherche le trajet le plus rapide à partir d'une heure de départ, en tenant compte du niveau,
 * du rythme, de l'attente, des heures de fermeture (voir SAISON) et de l'état des pistes du jour
 * (js/16-etat-pistes.js : remontées et pistes fermées évitées, horaires réels des remontées).
 */
import { SAISON } from './00-saison.js';
import { $, GEO, IOS, dur, fmt, html, key, km, load, nowMin, raw, save, svg, toMin } from './01-outils.js';
import { BUS_END, CC, CN, DEP_MAX, LINK, OPEN, depDefault, rkP } from './02-constantes.js';
import { PLAN_JOIN, VILLAGES } from './03-plan-officiel.js';
import { LI, ME, PI, PO, ST, byId, mine } from './04-etat.js';
import { findItem, fitBox, k, mainSeg, pathOf, scaleIcons, setPickMode, unit } from './05-carte.js';
import { itMode } from './07-vues.js';
import { T3 } from './08-vue-3d.js';
import { sunOff } from './09-meteo-soleil.js';
import { gpsStart, startGuide } from './10-gps.js';
import { go } from './11-carnet.js';
import { deadHTML, homeSum, renderToday } from './12-aujourdhui.js';
import { etatFermes, etatHeure, etatJour, etatRetards, etatSig } from './16-etat-pistes.js';
/* ================= Itinéraire (graphe + Dijkstra) ================= */
export let GR8 = null,
  grP = null;
// Réparation du réseau : dans les tracés OSM, deux bouts de piste peuvent se toucher (moins de 8 m, même altitude à 8 m près)
// sans être reliés ; on ajoute un court passage à pied dans les deux sens pour ne pas couper des secteurs entiers.
function stitch(g) {
  const N = g.z.length,
    X = g.n,
    Z = g.z,
    E = g.e,
    have = new Set();
  for (let i = 0; i < E.length; i += 5) have.add(E[i] * N + E[i + 1]);
  const cell = new Map(),
    ck = (x, y) => Math.floor(x) + ',' + Math.floor(y);
  for (let u = 0; u < N; u++) {
    const kk = ck(X[2 * u], X[2 * u + 1]);
    if (!cell.has(kk)) cell.set(kk, []);
    cell.get(kk).push(u);
  }
  const add = [];
  for (let u = 0; u < N; u++) {
    const cx = Math.floor(X[2 * u]),
      cy = Math.floor(X[2 * u + 1]);
    for (let dx = -1; dx <= 1; dx++)
      for (let dy = -1; dy <= 1; dy++) {
        const L = cell.get(cx + dx + ',' + (cy + dy));
        if (!L) continue;
        for (const v of L) {
          if (v <= u) continue;
          const d = Math.hypot(X[2 * u] - X[2 * v], X[2 * u + 1] - X[2 * v + 1]);
          if (d > 0.8 || Math.abs(Z[u] - Z[v]) > 8) continue;
          const m = Math.max(1, d * 10);
          if (!have.has(u * N + v)) add.push(u, v, 2, 0, m);
          if (!have.has(v * N + u)) add.push(v, u, 2, 0, m);
        }
      }
  }
  // Jonctions visibles sur le plan officiel 2026-27 mais absentes des tracés OSM (haut d'une piste ↔ piste ou gare voisine)
  const nodesOf = (ty, ref) => {
    const S = new Set();
    for (let i = 0; i < E.length; i += 5)
      if (E[i + 2] === ty && E[i + 3] === ref) {
        S.add(E[i]);
        S.add(E[i + 1]);
      }
    return [...S];
  };
  const pis = (n, c) =>
    PI.map((p, i) => [p, i])
      .filter(([p]) => p.n && key(p.n) === n && p.c === c)
      .map(([, i]) => i);
  const lEnd = (n, e) => {
    const i = LI.findIndex(l => key(l.n) === n);
    for (let j = 0; j < E.length; j += 5) if (E[j + 2] === 1 && E[j + 3] === i) return [e === 'top' ? E[j + 1] : E[j]];
    return [];
  };
  const endOf = (ids, e) => {
    let b = -1;
    ids.forEach(i =>
      nodesOf(0, i).forEach(u => {
        if (b < 0 || (e === 'top' ? Z[u] > Z[b] : Z[u] < Z[b])) b = u;
      })
    );
    return b;
  };
  const link = (u, cands) => {
    let b = -1,
      bd = 1e9;
    cands.forEach(v => {
      const d = Math.hypot(X[2 * u] - X[2 * v], X[2 * u + 1] - X[2 * v + 1]);
      if (d < bd && v !== u) {
        bd = d;
        b = v;
      }
    });
    if (b < 0 || bd > 60) return 0;
    const m = Math.max(1, bd * 10);
    add.push(u, b, 2, 0, m, b, u, 2, 0, m);
    return 1;
  };
  let joins = 0;
  for (const [a, c, e, to] of PLAN_JOIN) {
    const u = endOf(pis(a, c), e);
    if (u < 0) continue;
    const cands = to[0] === 'l' ? lEnd(to[1], to[2]) : pis(to[1], to[2]).flatMap(i => nodesOf(0, i));
    joins += link(u, cands);
  }
  // Remontées conseillées aux débutants pour rentrer : la redescente en cabine doit exister dans le réseau
  LI.forEach((l, i) => {
    if (!l.beg) return;
    let up = null,
      down = false;
    for (let j = 0; j < E.length; j += 5) {
      if (E[j + 3] !== i) continue;
      if (E[j + 2] === 1) up = [E[j], E[j + 1], E[j + 4]];
      if (E[j + 2] === 3) down = true;
    }
    if (up && !down) add.push(up[1], up[0], 3, i, up[2]);
  });
  g.e = E.concat(add);
  g.stitched = add.length / 5;
  g.joins = joins;
  return g;
}
export function graph() {
  if (GR8) return Promise.resolve(GR8);
  if (!grP)
    grP = fetch('graph.json')
      .then(r => {
        if (!r.ok) throw new Error('graph');
        return r.json();
      })
      .then(stitch)
      .then(g => {
        const N = g.z.length,
          E = g.e,
          M = E.length / 5;
        const cnt = new Int32Array(N + 1);
        for (let i = 0; i < M; i++) cnt[E[i * 5] + 1]++;
        for (let i = 0; i < N; i++) cnt[i + 1] += cnt[i];
        const to = new Int32Array(M),
          ty = new Int8Array(M),
          rf = new Int32Array(M),
          ln = new Float32Array(M),
          fill = cnt.slice(0, N);
        for (let i = 0; i < M; i++) {
          const j = fill[E[i * 5]]++;
          to[j] = E[i * 5 + 1];
          ty[j] = E[i * 5 + 2];
          rf[j] = E[i * 5 + 3];
          ln[j] = E[i * 5 + 4];
        }
        const fr = new Int32Array(M);
        for (let u = 0; u < N; u++) for (let j = cnt[u]; j < cnt[u + 1]; j++) fr[j] = u;
        const lift = [];
        for (let j = 0; j < M; j++) if (ty[j] === 1) lift[rf[j]] = [fr[j], to[j]];
        GR8 = { N, X: g.n, Z: g.z, off: cnt, to, ty, rf, ln, fr, lift, stitched: g.stitched, joins: g.joins };
        return GR8;
      })
      .catch(e => {
        grP = null;
        throw e;
      });
  return grP;
}
export const graphOr = () => graph().catch(() => null);
// Points d'où un retour à la maison existe à ce niveau (remontées et navettes comprises, sans tenir compte des horaires)
export function retSet(G, lvl) {
  G.ret = G.ret || {};
  const kk = lvl + '|' + ST.home + '|' + !!ST.nobus;
  if (G.ret[kk]) return G.ret[kk];
  if (!G.rin) {
    const cnt = new Int32Array(G.N + 1);
    for (let j = 0; j < G.to.length; j++) cnt[G.to[j] + 1]++;
    for (let i = 0; i < G.N; i++) cnt[i + 1] += cnt[i];
    const ix = new Int32Array(G.to.length),
      f = cnt.slice(0, G.N);
    for (let j = 0; j < G.to.length; j++) ix[f[G.to[j]]++] = j;
    G.rin = { cnt, ix };
  }
  const ok = new Uint8Array(G.N),
    q = placeNodes(G, 'home:');
  q.forEach(n => (ok[n] = 1));
  while (q.length) {
    const v = q.pop();
    for (let a = G.rin.cnt[v]; a < G.rin.cnt[v + 1]; a++) {
      const j = G.rin.ix[a],
        t = G.ty[j];
      if ((t === 0 || t === 5) && rkP(PI[G.rf[j]]) > lvl) continue;
      if ((t === 1 || t === 3) && LI[G.rf[j]].hide) continue;
      if ((t === 4 || t === 6) && ST.nobus) continue;
      const u = G.fr[j];
      if (!ok[u]) {
        ok[u] = 1;
        q.push(u);
      }
    }
  }
  return (G.ret[kk] = ok);
}
// Niveau minimal pour rentrer depuis un point (4 = impossible même en noir)
export const retLvl = (G, n) => {
  for (const l of [1, 2, 3]) if (retSet(G, l)[n]) return l;
  return 4;
};
export const LVN = ['', 'bleu', 'rouge', 'noir'];
export const findMy = (cls = 'btn ghost') =>
  IOS ? html`<a class="ibtn jcenter nodeco ${cls}" href="findmy://">Où est l'autre ? (Localiser)</a>` : '';
export function pisteBot(G, pi) {
  G.bot = G.bot || {};
  if (G.bot[pi] === undefined) {
    const s = mainSeg(PI[pi]);
    G.bot[pi] = nearOn(G, pi, s[s.length - 2], s[s.length - 1]);
  }
  return G.bot[pi];
}
export const NOGR = raw(
  '<div class="warn">Le calcul de trajet n\'a pas pu se charger. Reconnectez-vous une fois au réseau puis réessayez.</div>'
);
// Grille de recherche des nœuds du réseau (cases de 300 m) : on ne regarde que les cases autour du point
// au lieu des 6 000 nœuds, ce qui compte pendant le guidage GPS (appelé à chaque nouvelle position).
const GRID_C = 30;
function gridOf(G) {
  if (G.grid) return G.grid;
  let x0 = Infinity,
    y0 = Infinity,
    x1 = -Infinity,
    y1 = -Infinity;
  for (let i = 0; i < G.N; i++) {
    x0 = Math.min(x0, G.X[2 * i]);
    x1 = Math.max(x1, G.X[2 * i]);
    y0 = Math.min(y0, G.X[2 * i + 1]);
    y1 = Math.max(y1, G.X[2 * i + 1]);
  }
  const nx = Math.floor((x1 - x0) / GRID_C) + 1,
    ny = Math.floor((y1 - y0) / GRID_C) + 1,
    cells = Array.from({ length: nx * ny }, () => []);
  for (let i = 0; i < G.N; i++)
    cells[Math.floor((G.X[2 * i + 1] - y0) / GRID_C) * nx + Math.floor((G.X[2 * i] - x0) / GRID_C)].push(i);
  return (G.grid = { x0, y0, nx, ny, cells });
}
const gridCell = (g, v, v0, n) => Math.min(n - 1, Math.max(0, Math.floor((v - v0) / GRID_C)));
// Nœud le plus proche (à égalité, le plus petit numéro, comme un parcours complet)
export const near = (G, x, y) => {
  const g = gridOf(G),
    cx = gridCell(g, x, g.x0, g.nx),
    cy = gridCell(g, y, g.y0, g.ny);
  let b = -1,
    bd = Infinity;
  const look = (i, j) => {
    if (i < 0 || j < 0 || i >= g.nx || j >= g.ny) return;
    for (const n of g.cells[j * g.nx + i]) {
      const d = (G.X[2 * n] - x) ** 2 + (G.X[2 * n + 1] - y) ** 2;
      if (d < bd || (d === bd && n < b)) {
        bd = d;
        b = n;
      }
    }
  };
  // anneaux de cases de plus en plus larges ; au-delà de l'anneau r, tout nœud est à plus de r cases
  for (let r = 0, rMax = Math.max(g.nx, g.ny); r <= rMax; r++) {
    if (r === 0) look(cx, cy);
    else
      for (let k = -r; k <= r; k++) {
        look(cx + k, cy - r);
        look(cx + k, cy + r);
        if (k > -r && k < r) {
          look(cx - r, cy + k);
          look(cx + r, cy + k);
        }
      }
    if (b >= 0 && bd <= (r * GRID_C) ** 2) break;
  }
  return Math.max(b, 0);
};
// Plusieurs nœuds proches (≈300 m) : la position GPS ou un point libre peut tomber sur une piste d'un autre niveau ou un bout isolé du réseau
export const nearK = (G, x, y) => {
  const g = gridOf(G),
    b = near(G, x, y),
    lim = Math.max(((G.X[2 * b] - x) ** 2 + (G.X[2 * b + 1] - y) ** 2) * 4, 900),
    R = Math.sqrt(lim),
    c = [];
  for (let j = gridCell(g, y - R, g.y0, g.ny); j <= gridCell(g, y + R, g.y0, g.ny); j++)
    for (let i = gridCell(g, x - R, g.x0, g.nx); i <= gridCell(g, x + R, g.x0, g.nx); i++)
      for (const n of g.cells[j * g.nx + i]) {
        const d = (G.X[2 * n] - x) ** 2 + (G.X[2 * n + 1] - y) ** 2;
        if (d <= lim) c.push([d, n]);
      }
  c.sort((p, q) => p[0] - q[0] || p[1] - q[1]);
  return c.slice(0, 10).map(v => v[1]);
};
export const SPD = { v: 15, b: 20, r: 20, n: 14, f: 10 };
// Départs du train violet en minutes : [0] Tignes 1800 → Val d'Isère, [1] Val d'Isère → Tignes 1800
const TRAIN = [SAISON.trainViolet.versVal.map(toMin), SAISON.trainViolet.versTignes.map(toMin)];
export function nearOn(G, pi, x, y) {
  if (!G.pn) {
    G.pn = new Map();
    for (let j = 0; j < G.ty.length; j++)
      if (G.ty[j] === 0) {
        const r = G.rf[j];
        if (!G.pn.has(r)) G.pn.set(r, new Set());
        G.pn.get(r).add(G.fr[j]).add(G.to[j]);
      }
  }
  const S = G.pn.get(pi);
  if (!S) return near(G, x, y);
  let b = -1,
    bd = 1e18;
  for (const n of S) {
    const d = (G.X[2 * n] - x) ** 2 + (G.X[2 * n + 1] - y) ** 2;
    if (d < bd) {
      bd = d;
      b = n;
    }
  }
  return b;
}
// opt.full : renvoie toutes les durées (arbre depuis src) ; opt.noBus : sans navette ni train (par défaut, le
// réglage « Sans navette ni train ») ; opt.noTrain : sans le train violet ; opt.etat = false : sans l'état des
// pistes du jour (trajet de demain, ou pour expliquer un échec). Les options passent en paramètre :
// le réglage ST.nobus n'est plus modifié le temps d'un calcul.
export function dijkstra(G, src, dst, dep, maxr, opt = {}) {
  const N = G.N,
    dist = new Float64Array(N).fill(Infinity),
    pe = new Int32Array(N).fill(-1),
    T = new Set(dst);
  const h = [];
  const push = (d, u) => {
    h.push([d, u]);
    let i = h.length - 1;
    while (i) {
      const p = (i - 1) >> 1;
      if (h[p][0] <= h[i][0]) break;
      [h[p], h[i]] = [h[i], h[p]];
      i = p;
    }
  };
  const pop = () => {
    const t = h[0],
      l = h.pop();
    if (h.length) {
      h[0] = l;
      let i = 0;
      for (;;) {
        const a = 2 * i + 1,
          b = a + 1;
        let m = i;
        if (a < h.length && h[a][0] < h[m][0]) m = a;
        if (b < h.length && h[b][0] < h[m][0]) m = b;
        if (m === i) break;
        [h[m], h[i]] = [h[i], h[m]];
        i = m;
      }
    }
    return t;
  };
  src.forEach(s => {
    dist[s] = 0;
    push(0, s);
  });
  const noBus = opt.noBus ?? !!ST.nobus,
    noTrain = noBus || !!opt.noTrain,
    pace = ST.pace,
    wait = ST.wait * 60,
    cls = toMin(ST.close),
    lk = toMin(ST.link),
    E = opt.etat === false ? null : etatJour();
  let hit = -1;
  while (h.length) {
    const [d, u] = pop();
    if (d > dist[u]) continue;
    if (T.has(u)) {
      hit = u;
      break;
    }
    const clock = dep + d / 60;
    for (let j = G.off[u]; j < G.off[u + 1]; j++) {
      const t = G.ty[j],
        r = G.rf[j],
        L = G.ln[j];
      let c;
      if (t === 0 || t === 5) {
        const p = PI[r];
        if (rkP(p) > maxr || (E && E.piste[r] && E.piste[r].x)) continue;
        c = t === 0 ? L / ((SPD[p.c] * pace) / 3.6) : L / ((8 * pace) / 3.6);
      } else if (t === 1 || t === 3) {
        const l = LI[r],
          e = E && E.lift[r];
        if (l.hide || (e && e.x)) continue;
        // horaires du bulletin s'il les donne, sinon ouverture de la saison et fermeture réglée dans Séjour
        const op = e && e.o !== null ? e.o : OPEN,
          cl = e && e.c !== null ? e.c : LINK.has(key(l.n)) ? lk : cls;
        let w = l.t === 'Tapis' ? 0 : l.t === 'Téléski' ? Math.min(wait, 120) : wait;
        if (clock < op) w += (op - clock) * 60;
        if (clock + w / 60 > cl) continue;
        c = L / l.v + w;
      } else if (t === 4) {
        if (noBus || clock > BUS_END) continue;
        c = r * 60 + 300;
      } else if (t === 6) {
        if (noTrain) continue;
        const nx = TRAIN[r].find(x => x >= clock + 1);
        if (nx === undefined) continue;
        c = (nx - clock) * 60 + 600;
      } else c = L / 1.2;
      const nd = d + c,
        v = G.to[j];
      if (nd < dist[v]) {
        dist[v] = nd;
        pe[v] = j;
        push(nd, v);
      }
    }
  }
  if (opt.full) return dist;
  if (hit < 0) return null;
  const path = [];
  let u = hit;
  while (pe[u] >= 0) {
    path.push(pe[u]);
    u = G.fr[pe[u]];
  }
  path.reverse();
  return { t: dist[hit], path, dep, dist };
}
// Pourquoi aucun trajet n'existe : l'heure, l'option « sans navette » ou le niveau (le premier qui débloque).
// Renvoie la fin d'une phrase : « <lieu> n'est pas accessible sans navette… »
const LVP = ['', 'bleues', 'rouges', 'noires'],
  LVS = ['', 'bleue', 'rouge', 'noire'];
export function whyNot(G, src, dst, t, maxr, base = {}) {
  if (t > OPEN && dijkstra(G, src, dst, OPEN, maxr, base))
    return "n'est plus accessible à cette heure : remontées fermées";
  if (base.etat !== false && etatJour()) {
    const R0 = dijkstra(G, src, dst, t, maxr, { etat: false });
    if (R0) {
      const f = etatFermes(G, R0.path);
      return `n'est pas accessible avec les remontées et pistes ouvertes aujourd'hui${f.length ? ` (fermé : ${f.slice(0, 3).join(', ')}${f.length > 3 ? '…' : ''})` : ''}, d'après le bulletin des pistes de ${etatHeure()}`;
    }
  }
  if (ST.nobus && dijkstra(G, src, dst, Math.min(t, OPEN), maxr, { ...base, noBus: false }))
    return "n'est pas accessible sans navette : décochez « Sans navette ni train »";
  for (let l = maxr + 1; l <= 3; l++)
    if (dijkstra(G, src, dst, OPEN, l, base))
      return `n'est pas accessible en restant sur les pistes ${LVP[maxr]} : il faut passer par une ${LVS[l]} (niveau réglable dans « Aller à… »)`;
  return "n'est pas accessible depuis ce point";
}
const STOPS = [
  ['Daille', 'La Daille'],
  ['Funival', 'La Daille'],
  ['Olympique', "Val d'Isère"],
  ['Solaise', "Val d'Isère"],
  ['Fornet', 'Le Fornet'],
  ['Tufs', 'Val Claret'],
  ['Tovière', 'Tignes Le Lac'],
  ['TSD6 Chaudannes', 'Le Lavachet'],
  ['TCD10 des Boisses', 'Tignes 1800'],
  ['TCD8 des Brévières', 'Les Brévières']
];
// Tracé des navettes et du train violet le long des routes (relevé sur le plan IGN), en unités de la carte.
// Chaque ligne relie deux arrêts (remontées du bas) ; le sens inverse est déduit.
const BUSGEO = [
  [
    'TCD8 des Brévières',
    'TCD10 des Boisses',
    [
      555.5, 264, 554.5, 268.5, 561.5, 287, 562, 295, 556.5, 302.5, 570, 313.5, 569, 322, 563, 322.5, 561.5, 335, 569,
      340.5, 569.5, 348.5, 574, 350.5, 573.5, 354
    ]
  ],
  [
    'TCD10 des Boisses',
    'Tovière',
    [
      573.5, 354, 573, 362, 576.5, 370.5, 584, 379, 591.5, 381, 594.5, 387, 599, 387.5, 592.5, 395, 594, 408, 586.5,
      410.5, 587.5, 436, 592.5, 441.5, 592.5, 464, 613.5, 483, 614, 487.5, 601.5, 506.5, 597.5, 529.5, 590.5, 531,
      578.5, 544.5, 580, 562, 570.5, 572, 569.5, 576.5, 564.5, 579.5, 545.5, 582, 535.5, 591, 528, 591.5, 524.5, 595.5,
      522.5, 602, 509, 604.5, 484, 619, 468.5, 639.5, 468.5, 643, 444, 671, 444.5, 684, 447, 686.5
    ]
  ],
  ['Tovière', 'TSD6 Chaudannes', [447, 686.5, 447, 674.5, 444.5, 670, 462.5, 649, 467.5, 648, 474.5, 640]],
  [
    'Tovière',
    'Tufs',
    [
      447, 686.5, 438.5, 687, 434.5, 684, 419.5, 693.5, 410, 695, 388, 711.5, 388, 718, 382.5, 723.5, 382, 745.5, 394.5,
      764, 394.5, 769, 384.5, 788.5, 384.5, 822.5, 398.5, 837
    ]
  ],
  [
    'Daille',
    'Olympique',
    [888.5, 769.5, 901, 770, 936.5, 834.5, 993, 886.5, 993.5, 897.5, 989.5, 906.5, 985.5, 908.5, 985.5, 925.5]
  ],
  [
    'Olympique',
    'Fornet',
    [
      985.5, 925.5, 986, 908.5, 989, 907, 992.5, 898.5, 996.5, 898.5, 1001.5, 893.5, 1006.5, 894, 1042, 917.5, 1048.5,
      917.5, 1069.5, 926.5, 1080.5, 927, 1114, 919, 1151.5, 918.5, 1198.5, 909, 1223, 908, 1245.5, 894, 1256, 884.5,
      1261.5, 885
    ]
  ],
  ['Solaise', 'Olympique', [995, 924, 985.5, 925.5]],
  [
    'TCD10 des Boisses',
    'Funival',
    [
      573.5, 354, 573, 362.5, 576, 369.5, 584.5, 379.5, 592, 381.5, 595.5, 387.5, 612, 382, 632, 392, 639, 392.5, 647,
      387, 652, 372, 655, 379, 699.5, 421, 701.5, 429, 710.5, 440, 728.5, 484, 735, 490.5, 738.5, 499, 738.5, 511, 743,
      515.5, 743, 526, 748, 544.5, 769, 565.5, 781.5, 582.5, 781, 591, 775, 596, 774.5, 610.5, 770, 619.5, 782, 626,
      789.5, 626, 811, 646.5, 815, 646.5, 845, 677.5, 848, 687.5, 856, 696, 856, 700.5, 870, 715, 870, 719.5, 891, 746,
      896.5, 763.5, 888.5, 771.5
    ]
  ]
];
// Liaisons directes du réseau qui passent par un autre arrêt : [départ, arrivée, arrêt intermédiaire]
const BUSVIA = [['Daille', 'Fornet', 'Olympique']];
export function busNet(G) {
  if (G.bg) return G.bg;
  const nd = n => {
      const i = liftByName(n);
      return i >= 0 && G.lift[i] ? G.lift[i][0] : -1;
    },
    geo = new Map(),
    via = new Map();
  const put = (u, v, P, w) => {
    const R = [];
    for (let i = P.length - 2; i >= 0; i -= 2) R.push(P[i], P[i + 1]);
    geo.set(u + '-' + v, P);
    geo.set(v + '-' + u, R);
    if (w) {
      via.set(u + '-' + v, w);
      via.set(v + '-' + u, w);
    }
  };
  for (const [A, B, P] of BUSGEO) {
    const u = nd(A),
      v = nd(B);
    if (u < 0 || v < 0) continue;
    // extrémités exactement sur les arrêts du réseau
    put(u, v, [G.X[2 * u], G.X[2 * u + 1], ...P.slice(2, -2), G.X[2 * v], G.X[2 * v + 1]]);
  }
  for (const [A, B, M] of BUSVIA) {
    const u = nd(A),
      v = nd(B),
      m = nd(M),
      P = geo.get(u + '-' + m),
      Q = geo.get(m + '-' + v);
    if (P && Q) put(u, v, [...P, ...Q.slice(2)], [m]);
  }
  return (G.bg = { geo, via });
}
// Points du trajet d'une navette ou du train entre deux arrêts (ligne droite si le tracé manque)
const busGeo = (G, a, b) => busNet(G).geo.get(a + '-' + b) || [G.X[2 * a], G.X[2 * a + 1], G.X[2 * b], G.X[2 * b + 1]];
function stopName(G, n) {
  for (const [l, v] of STOPS) {
    const i = liftByName(l);
    if (i >= 0 && G.lift[i] && G.lift[i][0] === n) return v;
  }
  return '';
}
export function summarize(G, R) {
  const st = [];
  let ski = 0,
    desc = 0,
    lifts = 0;
  const pace = ST.pace;
  let walkBefore = 0;
  for (const j of R.path) {
    const t = G.ty[j],
      r = G.rf[j],
      L = G.ln[j],
      a = G.fr[j],
      b = G.to[j];
    let kind,
      ref,
      lab,
      sec,
      via = [];
    if (t === 0 || t === 5) {
      const p = PI[r];
      kind = 'p';
      ref = p.c + '|' + (p.n || '');
      lab = p.n || 'Piste ' + CN[p.c].toLowerCase();
      sec = t === 0 ? L / ((SPD[p.c] * pace) / 3.6) : L / ((8 * pace) / 3.6);
      ski += L;
      desc += Math.max(0, G.Z[a] - G.Z[b]);
      st.c = p.c;
    } else if (t === 1 || t === 3) {
      const l = LI[r];
      kind = 'l';
      ref = l.id + t;
      lab =
        (t === 3 ? 'Descente en ' : '') + l.t.toLowerCase() + ' ' + l.n + (t === 3 ? ' (si autorisée ce jour-là)' : '');
      sec = L / l.v;
      lifts++;
    } else if (t === 4) {
      kind = 'bus';
      ref = 'bus';
      const A = stopName(G, a),
        B = stopName(G, b);
      lab = `Navette gratuite${A && B ? ' ' + A + ' → ' + B : ''}`;
      sec = r * 60;
      via = (busNet(G).via.get(a + '-' + b) || []).map(n => stopName(G, n)).filter(Boolean);
    } else if (t === 6) {
      kind = 'bus';
      ref = 'tr' + j;
      const dp = R.dep + R.dist[b] / 60 - 10;
      lab = `Train violet ${r === 0 ? "Tignes 1800 → Val d'Isère" : "Val d'Isère → Tignes 1800"}, départ ${fmt(dp)}`;
      sec = 600;
    } else {
      // passage à pied : rattaché à l'étape précédente, son temps compris (sinon les étapes ne font pas le total)
      const walk = R.dist ? R.dist[b] - R.dist[a] : L / 1.2;
      if (st.length) {
        st[st.length - 1].L += L;
        st[st.length - 1].sec += walk;
        st[st.length - 1].pts.push(G.X[2 * b], G.X[2 * b + 1]);
      } else walkBefore += walk;
      continue;
    }
    if (R.dist) sec = Math.max(sec, R.dist[b] - R.dist[a]);
    // marche avant la première étape : comptée dans celle-ci
    sec += walkBefore;
    walkBefore = 0;
    const last = st[st.length - 1];
    const bus = t === 4 || t === 6;
    if (last && last.kind === kind && last.ref === ref) {
      last.sec += sec;
      last.L += L;
      if (bus) last.pts.push(...busGeo(G, a, b).slice(2));
      else last.pts.push(G.X[2 * b], G.X[2 * b + 1]);
      if (kind === 'bus' && ref === 'bus') {
        // navette qui continue : l'arrêt où l'on est passé devient « via »
        const M = stopName(G, a),
          B = stopName(G, b);
        last.via.push(...(M ? [M] : []), ...via);
        if (B) last.lab = last.lab.replace(/→ .*$/, '→ ' + B);
      }
    } else
      st.push({
        kind,
        ref,
        lab,
        sec,
        L,
        c: kind === 'p' ? PI[r].c : null,
        id: kind === 'p' ? PI[r].id : kind === 'l' ? LI[r].id : null,
        up: t === 1,
        t,
        via,
        pts: bus ? busGeo(G, a, b).slice() : [G.X[2 * a], G.X[2 * a + 1], G.X[2 * b], G.X[2 * b + 1]]
      });
  }
  // fusionner les petits tronçons de piste sans nom dans le précédent de même couleur
  const out = [];
  for (const s of st) {
    const l = out[out.length - 1];
    // … et une même piste découpée en plusieurs morceaux dans OSM (« Henri » puis « Henri ») n'apparaît qu'une fois
    if (
      l &&
      s.kind === 'p' &&
      l.kind === 'p' &&
      (s.ref === l.ref || ((!s.ref.split('|')[1] || s.L < 80) && l.c === s.c))
    ) {
      l.sec += s.sec;
      l.L += s.L;
      l.pts.push(...s.pts);
    } else out.push(s);
  }
  // un bout sans nom en début de descente (juste après une remontée) : rattaché à la piste qui suit
  for (let i = out.length - 2; i >= 0; i--) {
    const s = out[i],
      n = out[i + 1];
    if (s.kind === 'p' && n.kind === 'p' && !s.ref.split('|')[1] && s.c === n.c) {
      n.sec += s.sec;
      n.L += s.L;
      n.pts = [...s.pts, ...n.pts];
      out.splice(i, 1);
    }
  }
  // navettes : les arrêts traversés, pour ne pas croire à un trajet direct
  for (const s of out) {
    if (s.kind !== 'bus' || !s.via || !s.via.length) continue;
    const ends = s.lab.match(/gratuite (.*) → (.*)$/),
      v = [...new Set(s.via)].filter(n => !ends || (n !== ends[1] && n !== ends[2]));
    if (v.length) s.lab += ` (via ${v.join(', ')})`;
  }
  return { steps: out, ski, desc, lifts };
}

/* lieux */
function liftByName(n) {
  return LI.findIndex(l => l.n === n);
}
export function placeNodes(G, v) {
  if (!v) return [];
  const [t, a] = [v.slice(0, v.indexOf(':')), v.slice(v.indexOf(':') + 1)];
  if (t === 'home') return placeNodes(G, 'v:' + ST.home);
  if (t === 'gps') return ME ? nearK(G, ME.x, ME.y) : [];
  if (t === 'v') {
    const vv = VILLAGES.find(x => x[0] === a);
    return vv
      ? vv[2]
          .map(liftByName)
          .filter(i => i >= 0 && G.lift[i])
          .map(i => G.lift[i][0])
      : [];
  }
  if (t === 'lt' || t === 'lb') {
    const L = G.lift[+a];
    return L ? [L[t === 'lt' ? 1 : 0]] : [];
  }
  if (t === 'xy') {
    const [x, y] = a.split(',').map(Number);
    return nearK(G, x, y);
  }
  if (t === 'pt' || t === 'pb') {
    const p = byId[a];
    if (!p || p.k !== 'p') return [];
    const s = mainSeg(p);
    return [t === 'pt' ? near(G, s[0], s[1]) : near(G, s[s.length - 2], s[s.length - 1])];
  }
  if (t === 'o' || t === 'm') {
    const o = findItem(a);
    return o ? [near(G, o.x, o.y)] : [];
  }
  return [];
}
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
  itMode('A');
  routeNow();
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
  $('#rGo').onclick = routeNow;
  document.querySelectorAll('.noBus').forEach(c => {
    c.checked = !!ST.nobus;
    c.onchange = () => {
      ST.nobus = c.checked;
      save('tvi3.set', ST);
      document.querySelectorAll('.noBus').forEach(x => (x.checked = ST.nobus));
      homeDeadline();
      if ($('#vToday').classList.contains('on')) renderToday();
    };
  });
  $('#rFrom').onchange = () => homeDeadline();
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
function depRefresh() {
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
export let lastRoute = null;
// opt.ski : trajet à skis demandé depuis le résultat (bouton « Voir le trajet à skis »)
// Départ et arrivée choisis, en nœuds du réseau ; null (et l'explication affichée) s'ils ne conviennent pas
function routeEnds(G, out) {
  const fv = $('#rFrom').value,
    tv = $('#rTo').value;
  if (!ME && (fv === 'gps:' || tv === 'gps:')) {
    out.innerHTML = raw(
      '<div class="warn">Position GPS pas encore trouvée : touchez le bouton de localisation sur la carte, puis réessayez.</div>'
    );
    if (GEO) gpsStart();
    return null;
  }
  const src = placeNodes(G, fv),
    dst = placeNodes(G, tv);
  if (!src.length || !dst.length) {
    out.innerHTML = html`<div class="warn">
      ${tv ? 'Choisissez un départ et une arrivée.' : 'Choisissez où vous allez dans « À ».'}
    </div>`;
    return null;
  }
  if (/^(v|o|lt|lb|m|home):/.test(tv)) save('tvi3.rto', tv); // proposée au prochain lancement
  if (src.some(s => dst.includes(s))) {
    out.innerHTML = raw('<div class="warn">Vous y êtes déjà.</div>');
    return null;
  }
  return { src, dst };
}
// Le trajet à skis, proposé à côté du plus rapide quand celui-ci prend la navette ou le train
function routeAlt(G, R, S, src, dst, dep, lvl, ski, base) {
  // Le plus rapide est parfois tout en navette ou en train, même en pleine journée de ski : on montre aussi
  // le trajet à skis, que la plupart des skieurs préfèrent, avec son temps, pour choisir en connaissance de cause.
  if (ski)
    return html`<div class="alt">
      <span>Trajet à skis, sans navette ni train.</span><button class="btn ghost" id="rFast">Le plus rapide</button>
    </div>`;
  else if (!ST.nobus && !S.ski && R.path.some(j => G.ty[j] === 4 || G.ty[j] === 6)) {
    const R2 = dijkstra(G, src, dst, dep, lvl, { ...base, noBus: true });
    if (R2)
      return html`<div class="alt">
        <span>À skis : <b>${dur(R2.t)}</b> · arrivée ${fmt(dep + R2.t / 60)}</span
        ><button class="btn ghost" id="rSki">Voir le trajet à skis</button>
      </div>`;
  }
  return '';
}
// Avertissement si le retour vers la maison depuis l'arrivée dépasse le niveau choisi
function routeWarn(G, dst, lvl) {
  const rl = $('#rTo').value === 'home:' ? 1 : Math.min(...dst.map(n => retLvl(G, n)));
  return rl > lvl
    ? html`<div class="warn">
        ${rl > 3 ? "Depuis l'arrivée, aucune piste ne ramène à la maison : prévoyez de redescendre en remontée." : "Attention : depuis l'arrivée, le retour vers la maison demande le niveau " + LVN[rl] + '.'}
      </div>`
    : '';
}
// État des pistes du jour : dit qu'il a servi, et prévient d'une remontée dont l'ouverture est retardée
function routeEtat(G, R, base) {
  if (base.etat === false || !etatJour()) return '';
  const ret = etatRetards(G, R.path);
  return html`${ret.length ? html`<div class="warn">Ouverture retardée aujourd'hui : ${ret.join(', ')}.</div>` : ''}
    <p class="small resn0">
      Remontées et pistes fermées aujourd'hui évitées, horaires du jour : bulletin des pistes de ${etatHeure()}.
    </p>`;
}
// Résultat du calcul : durée, chiffres, étapes
function routeHTML(G, R, S, src, dst, dep, lvl, ski, base) {
  const ico = s =>
    s.kind === 'l'
      ? html`<span class="ic2 bg-head">${s.up ? '↑' : '↓'}</span>`
      : s.kind === 'bus'
        ? raw('<span class="bg-bus ic2">Bus</span>')
        : html`<span class="k-${s.c} ic2">${CN[s.c][0]}</span>`;
  // départ affiché quand ce n'est pas « maintenant » (le soir, le calcul part à 9:00 : sans cela on lisait
  // « arrivée 09:48 » sans comprendre)
  const later =
    Math.abs(dep - nowMin()) > 15
      ? html`<div class="small resn0">
          Départ à ${fmt(dep)}${dep < nowMin() - 15 && nowMin() > DEP_MAX ? ' (demain matin)' : ''}
        </div>`
      : '';
  return html`<div class="res">
      ${later}
      <div class="big">${dur(R.t)} · arrivée ${fmt(dep + R.t / 60)}</div>
      ${
        S.ski || S.lifts
          ? html`<div class="kv">
              <div><b>${km(S.ski)}</b>de pistes</div>
              <div><b>${Math.round(S.desc)} m</b>descendus</div>
              <div><b>${S.lifts}</b>remontée${S.lifts > 1 ? 's' : ''}</div>
            </div>`
          : raw('<div class="small resn">Sans piste ni remontée : trajet en navette et à pied.</div>')
      }
    </div>
    ${routeAlt(G, R, S, src, dst, dep, lvl, ski, base)}${routeWarn(G, dst, lvl)}${routeEtat(G, R, base)}
    <ol class="steps">
      ${S.steps.map(s => html`<li>${ico(s)}<span>${s.id ? html`<a class="inh" href="#" data-act="show" data-id="${s.id}">${s.lab}</a>` : s.lab}</span><span class="t">${Math.max(1, Math.round(s.sec / 60))} min</span></li>`)}
    </ol>
    <p class="small">
      Rythme ${ST.pace < 1 ? 'calme' : ST.pace > 1 ? 'rapide' : 'moyen'}, ${ST.wait} min d'attente par remontée.
      Suggestion calculée sur les tracés OSM : vérifiez les panneaux et les ouvertures.
    </p>
    <div class="row">
      <button class="btn f1" id="rShow">Voir sur la carte</button
      >${GEO ? raw('<button class="btn acc f1" id="rGuide">Guider</button>') : ''}
    </div>`;
}
export async function routeNow(opt) {
  const ski = !!(opt && opt.ski === true);
  const out = $('#rOut');
  out.innerHTML = raw('<p class="small">Calcul…</p>');
  const G = await graphOr();
  if (!G) {
    out.innerHTML = NOGR;
    return;
  }
  depRefresh();
  const E = routeEnds(G, out);
  if (!E) return;
  const { src, dst } = E;
  const dep = toMin($('#rDep').value) ?? depDefault(),
    lvl = ST.lvl;
  // départ demain matin (calcul fait le soir) : l'état des pistes d'aujourd'hui ne vaut pas pour demain
  const base = dep < nowMin() - 15 && nowMin() > DEP_MAX ? { etat: false } : {};
  // calcul « à skis » ponctuel : comme la case « Sans navette ni train », sans toucher au réglage enregistré
  const R = dijkstra(G, src, dst, dep, lvl, ski ? { ...base, noBus: true } : base);
  if (!R) {
    const r2 = dijkstra(G, src, dst, OPEN, lvl, base);
    out.innerHTML = html`<div class="warn">
      ${r2 ? 'Aucun trajet possible en partant à ' + fmt(dep) + ' : les remontées nécessaires seront fermées. Essayez plus tôt.' : "L'arrivée " + whyNot(G, src, dst, dep, lvl, base) + '.'}
    </div>`;
    clearRoute();
    homeDeadline();
    return;
  }
  const S = summarize(G, R);
  lastRoute = { G, R, S, dst, maxr: lvl, ski };
  out.innerHTML = routeHTML(G, R, S, src, dst, dep, lvl, ski, base);
  $('#rShow').onclick = () => showRoute();
  if ($('#rSki')) $('#rSki').onclick = () => routeNow({ ski: true });
  if ($('#rFast')) $('#rFast').onclick = () => routeNow();
  if (GEO)
    $('#rGuide').onclick = () => {
      showRoute();
      startGuide(S.steps, { dst, maxr: lvl, eta: dep + R.t / 60, ski });
    };
  homeDeadline();
}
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
const stepIco = s =>
  s.kind === 'l'
    ? ['var(--head)', s.up ? '↑' : '↓', 'bg-head']
    : s.kind === 'bus'
      ? ['#6d8b74', 'Bus', 'bg-bus']
      : s.kind === 'R'
        ? ['#8a3ffc', 'R', 'bg-resto']
        : s.kind === 'H'
          ? ['var(--head)', '⌂', 'bg-head']
          : [CC[s.c] || '#888', '', CC[s.c] ? 'k-' + s.c : 'k-x'];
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
        <span class="n ${cls}">${o.num ? i + 1 : t || ''}</span
        ><span
          >${s.lab}${s.kind === 'p' && s.c ? html`<small>${CN[s.c]}${kmv ? ' · ' + km(kmv) : ''}</small>` : s.kind === 'l' && kmv ? html`<small>${km(kmv)}</small>` : s.sub ? html`<small>${s.sub}</small>` : ''}</span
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
function clearRoute() {
  $('#gRoute').innerHTML = '';
  ROUTE = null;
  ROUTEV = null;
  $('#rSteps').classList.remove('on');
  if (T3) T3.paint();
}
export async function homeDeadline() {
  const out = $('#tdDeadR'),
    sel = $('#tdFrom');
  if (!out || !sel || ME) return;
  const G = await graphOr();
  if (!G || !$('#tdDeadR')) return;
  const src = placeNodes(G, sel.value),
    dst = placeNodes(G, 'home:');
  if (!src.length) {
    out.innerHTML = '';
    return;
  }
  if (src.some(s => dst.includes(s))) {
    out.innerHTML = raw('<p class="small">Le départ choisi est déjà à la maison.</p>');
    return;
  }
  const D = latestDep(G, src, dst, ST.lvl);
  homeSum(D);
  if (!D) {
    out.innerHTML = raw('<div class="warn">Pas de trajet vers la maison à ce niveau depuis ce point.</div>');
    return;
  }
  out.innerHTML = deadHTML(D, false); // affichage commun avec le calcul depuis la position GPS
}
// Les heures limites ne dépendent que du lieu, du niveau et des réglages : gardées en mémoire, l'alerte de
// retour (une fois par minute pendant le suivi GPS) ne refait pas ses ~20 calculs tant qu'on ne bouge pas.
export const depMemo = { G: null, m: new Map() };
export function latestDep(G, src, dst, lvl) {
  const H0 = toMin(ST.close) + 150;
  const kk = [src, dst, lvl, ST.close, ST.link, ST.nobus, ST.pace, ST.wait, etatSig()].join('|');
  if (depMemo.G !== G) depMemo.m.clear();
  depMemo.G = G;
  let ab = depMemo.m.get(kk);
  // a : sans le train violet (selon le réglage pour les navettes) ; b : plan B, navettes et train permis
  const f = opt => {
    let lo = OPEN,
      hi = H0;
    if (!dijkstra(G, src, dst, lo, lvl, opt)) return null;
    if (dijkstra(G, src, dst, hi, lvl, opt)) return hi;
    while (hi - lo > 2) {
      const m = (lo + hi) >> 1;
      dijkstra(G, src, dst, m, lvl, opt) ? (lo = m) : (hi = m);
    }
    return lo;
  };
  if (!ab) {
    ab = [f({ noTrain: true }), f({ noBus: false })];
    if (depMemo.m.size > 50) depMemo.m.clear();
    depMemo.m.set(kk, ab);
  }
  const [a, b] = ab;
  if (a === null && b === null) return null;
  const R = dijkstra(G, src, dst, a !== null ? Math.min(a, nowMin()) : OPEN, lvl, { noTrain: true });
  const free = a === H0;
  return {
    ski: a !== null && !free ? a - 5 : null,
    free,
    skiT: R ? R.t : 0,
    bus: b !== null && b !== H0 && !free ? b - 5 : null
  };
}

// modifiées depuis d'autres fichiers (un import ne peut pas être réaffecté)
export const setROUTE = v => (ROUTE = v);
export const setROUTEV = v => (ROUTEV = v);
export const setLastRoute = v => (lastRoute = v);
