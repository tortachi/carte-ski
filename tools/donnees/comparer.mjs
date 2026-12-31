/*
 * Compare des données générées (tools/donnees/sortie/) avec celles servies par l'appli (racine du dépôt).
 *
 *   node tools/donnees/comparer.mjs [--avant .] [--apres tools/donnees/sortie]
 *
 * data.json : éléments ajoutés et disparus, et pour ceux repris, part des champs identiques (ou presque).
 * graph.json : arêtes communes par type, puis temps de trajet estimés entre toutes les gares (haut d'une remontée
 * → bas d'une autre, à vitesse moyenne, sans horaires) : écart médian et pires écarts.
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { ICI, RACINE, lireJSON, options } from './commun.mjs';

const pc = (a, b) => (b ? Math.round((100 * a) / b) + ' %' : '-');

function comparerData(A, B) {
  const lignes = [];
  for (const k of ['pistes', 'lifts', 'pois']) {
    const ia = new Map(A[k].map(x => [x.id, x])),
      ib = new Map(B[k].map(x => [x.id, x]));
    const partis = [...ia.keys()].filter(i => !ib.has(i)),
      venus = [...ib.keys()].filter(i => !ia.has(i));
    lignes.push(`\n${k} : ${A[k].length} → ${B[k].length} ; disparus ${partis.length}, nouveaux ${venus.length}`);
    if (partis.length) lignes.push('  disparus : ' + partis.map(i => `${i} (${ia.get(i).n || ''})`).join(', '));
    if (venus.length) lignes.push('  nouveaux : ' + venus.map(i => `${i} (${ib.get(i).n || ''})`).join(', '));
    const communs = [...ia.keys()].filter(i => ib.has(i));
    const champs = [...new Set(communs.flatMap(i => Object.keys(ia.get(i))))].filter(c => c !== 'id');
    const res = champs.map(c => {
      let eg = 0,
        proche = 0;
      for (const i of communs) {
        const a = ia.get(i)[c],
          b = ib.get(i)[c];
        if (JSON.stringify(a) === JSON.stringify(b)) eg++;
        else if (typeof a === 'number' && typeof b === 'number' && Math.abs(a - b) <= Math.max(1, Math.abs(a) * 0.02))
          proche++;
      }
      return `${c} ${pc(eg, communs.length)}${proche ? ` (+${pc(proche, communs.length)} à 2 % près)` : ''}`;
    });
    lignes.push(`  champs identiques (${communs.length} repris) : ` + res.join(', '));
  }
  return lignes;
}

// Temps de trajet estimés (s) depuis une gare, sans horaires : ski 7 m/s, à pied 1 m/s, remontée L / v + 2 min.
export function temps(g, data, depart) {
  const N = g.z.length,
    E = g.e,
    adj = Array.from({ length: N }, () => []);
  for (let i = 0; i < E.length; i += 5) {
    const [a, b, t, rf, ln] = E.slice(i, i + 5);
    const c =
      t === 0
        ? ln / 7
        : t === 1 || t === 3
          ? ln / data.lifts[rf].v + 120
          : t === 4
            ? rf * 60 + 300
            : t === 6
              ? 1800
              : ln / 1;
    adj[a].push([b, c]);
  }
  const d = new Float64Array(N).fill(Infinity),
    tas = new Tas();
  d[depart] = 0;
  tas.mettre(0, depart);
  while (tas.taille) {
    const [du, u] = tas.prendre();
    if (du > d[u]) continue;
    for (const [v, c] of adj[u]) if (du + c < d[v]) ((d[v] = du + c), tas.mettre(d[v], v));
  }
  return d;
}
class Tas {
  t = [];
  get taille() {
    return this.t.length;
  }
  mettre(k, v) {
    const t = this.t;
    t.push([k, v]);
    for (let i = t.length - 1; i > 0;) {
      const p = (i - 1) >> 1;
      if (t[p][0] <= t[i][0]) break;
      [t[p], t[i]] = [t[i], t[p]];
      i = p;
    }
  }
  prendre() {
    const t = this.t,
      r = t[0],
      x = t.pop();
    if (t.length) {
      t[0] = x;
      for (let i = 0; ;) {
        const a = 2 * i + 1,
          b = a + 1;
        let m = i;
        if (a < t.length && t[a][0] < t[m][0]) m = a;
        if (b < t.length && t[b][0] < t[m][0]) m = b;
        if (m === i) break;
        [t[m], t[i]] = [t[i], t[m]];
        i = m;
      }
    }
    return r;
  }
}
export function gares(g, data) {
  const bas = [],
    haut = [];
  for (let i = 0; i < g.e.length; i += 5)
    if (g.e[i + 2] === 1) ((bas[g.e[i + 3]] = g.e[i]), (haut[g.e[i + 3]] = g.e[i + 1]));
  return data.lifts.map((l, i) => [l.id, bas[i], haut[i]]);
}

export function comparerReseau(gA, dA, gB, dB) {
  const lignes = [];
  const S = g => {
    const m = {};
    for (let i = 0; i < g.e.length; i += 5) (m[g.e[i + 2]] ??= new Set()).add(g.e.slice(i, i + 5).join(','));
    return m;
  };
  const a = S(gA),
    b = S(gB);
  lignes.push(`\ngraph.json : ${gA.z.length} → ${gB.z.length} nœuds, ${gA.e.length / 5} → ${gB.e.length / 5} arêtes`);
  const memes = gA.z.length === gB.z.length && gA.n.every((v, i) => v === gB.n[i]);
  if (memes) {
    let dz = 0;
    gA.z.forEach((v, i) => (dz += v !== gB.z[i]));
    lignes.push(`  mêmes nœuds ; altitudes différentes : ${dz}`);
    for (const t of Object.keys({ ...a, ...b })) {
      const x = a[t] || new Set(),
        y = b[t] || new Set();
      let c = 0;
      for (const k of x) c += y.has(k);
      lignes.push(`  type ${t} : ${x.size} → ${y.size}, communes ${c}`);
    }
  }
  // temps entre gares communes
  const GA = new Map(gares(gA, dA).map(([id, ...r]) => [id, r])),
    GB = new Map(gares(gB, dB).map(([id, ...r]) => [id, r]));
  const ids = [...GA.keys()].filter(i => GB.has(i));
  const ecarts = [];
  for (const i of ids) {
    const tA = temps(gA, dA, GA.get(i)[1]),
      tB = temps(gB, dB, GB.get(i)[1]);
    for (const j of ids) {
      if (i === j) continue;
      const x = tA[GA.get(j)[0]],
        y = tB[GB.get(j)[0]];
      if (isFinite(x) || isFinite(y)) ecarts.push([y - x, i, j, x, y]);
    }
  }
  const finis = ecarts.filter(e => isFinite(e[0])).map(e => e[0]);
  const coupes = ecarts.filter(e => !isFinite(e[0]));
  finis.sort((p, q) => p - q);
  const med = finis.length ? finis[finis.length >> 1] : 0;
  const pire = [...ecarts]
    .filter(e => isFinite(e[0]))
    .sort((p, q) => Math.abs(q[0]) - Math.abs(p[0]))
    .slice(0, 5);
  const ident = finis.filter(e => Math.abs(e) < 1).length;
  lignes.push(
    `  trajets entre gares : ${ecarts.length} ; identiques ${pc(ident, ecarts.length)} ; écart médian ${Math.round(med)} s ; ` +
      `${coupes.length} trajets possibles d'un côté seulement`
  );
  for (const [d, i, j, x, y] of pire)
    lignes.push(
      `  ${i} → ${j} : ${Math.round(x / 60)} min → ${Math.round(y / 60)} min (${d > 0 ? '+' : ''}${Math.round(d / 60)})`
    );
  return lignes;
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  const o = options({ avant: RACINE, apres: join(ICI, 'sortie') });
  const f = (d, n) => (existsSync(join(d, n)) ? lireJSON(join(d, n)) : null);
  const dA = f(o.avant, 'data.json'),
    dB = f(o.apres, 'data.json') || dA;
  const gA = f(o.avant, 'graph.json'),
    gB = f(o.apres, 'graph.json');
  const out = [];
  if (f(o.apres, 'data.json')) out.push(...comparerData(dA, dB));
  if (gA && gB) out.push(...comparerReseau(gA, dA, gB, dB));
  console.log(out.join('\n'));
}
