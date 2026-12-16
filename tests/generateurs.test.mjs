// Scripts de génération des données (tools/donnees) : ils doivent reproduire les fichiers servis par l'appli.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { Linter } from 'eslint';
import globals from 'globals';
import { ROOT, readJSON } from './aide.mjs';
import { BB, KX, KY, lirePNG, r1 } from '../tools/donnees/commun.mjs';
import { construireReseau } from '../tools/donnees/reseau.mjs';
import { H, L, creneaux, masque, milieuSejour, reliefMoyen, reliefPNG } from '../tools/donnees/relief.mjs';
import { construireData } from '../tools/donnees/data.mjs';

const OUT = join(ROOT, 'tools', 'donnees');
const D = readJSON('data.json'),
  G = readJSON('graph.json'),
  CORR = readJSON('tools/donnees/corrections.json'),
  REP = readJSON('tools/donnees/reparations.json');

test('mêmes constantes de projection que l’appli', () => {
  const src = readFileSync(join(ROOT, 'js', '02-constantes.js'), 'utf8');
  assert.equal(/export const BB = (\[[^\]]+\])/.exec(src)[1], JSON.stringify(BB).replace(/,/g, ', '));
  assert.equal(+/KX = ([\d.]+)/.exec(src)[1], KX);
  assert.equal(+/KY = ([\d.]+)/.exec(src)[1], KY);
});

test('arrondi au dixième comme l’outil d’origine (égalité vers le pair)', () => {
  assert.equal(r1(524.25), 524.2);
  assert.equal(r1(524.35), 524.4); // 524.35 vaut un peu plus que 524,35 en binaire
  assert.equal(r1(12.34), 12.3);
  assert.equal(r1(-1.25), -1.2);
});

test('reseau.mjs reproduit graph.json à partir de data.json', () => {
  const { graph, stats } = construireReseau(D, CORR, REP);
  assert.deepEqual(graph.n, G.n, 'coordonnées des nœuds');
  let dz = 0;
  graph.z.forEach((z, i) => (dz += Math.abs(z - G.z[i])));
  assert.ok(dz <= 1, `altitudes : ${dz} m d'écart au total`);
  const cles = g => new Set(Array.from({ length: g.e.length / 5 }, (_, i) => g.e.slice(5 * i, 5 * i + 5).join()));
  const a = cles(G),
    b = cles(graph);
  const manque = [...a].filter(k => !b.has(k)),
    surplus = [...b].filter(k => !a.has(k));
  assert.deepEqual([manque.slice(0, 5), surplus.slice(0, 5)], [[], []], 'arêtes différentes');
  assert.deepEqual(stats.reparations, { reprises: 323, ignorees: 0, ajoutees: 0 });
});

test('reseau.mjs : une piste modifiée sans issue est raccordée par la règle approchée', () => {
  const d = structuredClone(D);
  const i = d.pistes.findIndex(p => p.id === 'p:chardons');
  d.pistes[i].s = d.pistes[i].s.map(s => s.map(v => v + 0.05)); // tracé légèrement déplacé
  const rep = { ...REP, pistes: { ...REP.pistes } };
  const { graph, stats } = construireReseau(d, CORR, rep);
  assert.ok(stats.reparations.reprises > 300);
  // tout nœud de piste peut rejoindre une remontée
  const N = graph.z.length,
    inv = Array.from({ length: N }, () => []),
    ok = new Uint8Array(N),
    pile = [];
  for (let k = 0; k < graph.e.length; k += 5) {
    inv[graph.e[k + 1]].push(graph.e[k]);
    if (graph.e[k + 2] === 1) ((ok[graph.e[k]] = 1), pile.push(graph.e[k]));
  }
  while (pile.length) for (const u of inv[pile.pop()]) if (!ok[u]) ((ok[u] = 1), pile.push(u));
  const chardons = [];
  for (let k = 0; k < graph.e.length; k += 5)
    if (graph.e[k + 2] === 0 && graph.e[k + 3] === i) chardons.push(graph.e[k], graph.e[k + 1]);
  assert.ok(
    chardons.every(u => ok[u]),
    'Chardons reste coupée du réseau'
  );
});

test('relief.mjs reproduit relief.png et les calques d’ombre (99 %)', () => {
  const h = reliefMoyen();
  const a = lirePNG(readFileSync(join(ROOT, 'relief.png'))),
    b = lirePNG(reliefPNG(h));
  assert.deepEqual([b.largeur, b.hauteur], [a.largeur, a.hauteur]);
  assert.ok(Buffer.from(a.pixels).equals(Buffer.from(b.pixels)), 'relief.png différent');
  assert.equal(milieuSejour(), '2027-03-23');
  const cr = creneaux(milieuSejour());
  assert.equal(cr.length, 21);
  for (const [min, az, el] of [cr[0], cr[10], cr[20]]) {
    const f = `o${String((min / 60) | 0).padStart(2, '0')}${String(min % 60).padStart(2, '0')}.png`;
    const ref = lirePNG(readFileSync(join(ROOT, 'sun', f))).pixels;
    const m = masque(h, az, el);
    let eg = 0;
    for (let i = 0; i < L * H; i++) eg += (ref[4 * i + 3] === 0) === !!m[i];
    assert.ok(eg / (L * H) > 0.985, `${f} : ${((100 * eg) / (L * H)).toFixed(1)} % de pixels identiques`);
  }
});

test('data.mjs : identifiants gardés, champs complets', () => {
  const { data, bilan } = construireData(readJSON('tools/donnees/osm.json'), CORR, D);
  const ids = new Set();
  for (const k of ['pistes', 'lifts', 'pois'])
    for (const x of data[k]) {
      assert.ok(!ids.has(x.id), 'id en double : ' + x.id);
      ids.add(x.id);
    }
  // l'instantané OSM a été pris après data.json : quelques pistes ont été renommées ou redécoupées depuis
  assert.ok(bilan.pistes[1] >= 0.9 * D.pistes.length, `pistes reprises : ${bilan.pistes[1]}`);
  assert.ok(bilan.lifts[1] >= D.lifts.length - 1, `remontées reprises : ${bilan.lifts[1]}`);
  assert.ok(bilan.pois[1] >= D.pois.length - 1, `points repris : ${bilan.pois[1]}`);
  const champs = Object.keys(D.pistes[0]);
  for (const p of data.pistes) assert.deepEqual(Object.keys(p), champs, 'champs de ' + p.id);
  for (const l of data.lifts) assert.ok(l.v > 0 && l.L > 0 && l.top > l.bot, 'remontée ' + l.id);
  // les points repris sont identiques à ceux d'origine
  const ancien = new Map(D.pois.map(o => [o.id, o]));
  const diff = data.pois.filter(o => ancien.has(o.id) && JSON.stringify(o) !== JSON.stringify(ancien.get(o.id)));
  assert.deepEqual(diff, []);
  assert.deepEqual(data.old, D.old);
});

test('relecture ESLint des scripts de tools/donnees', () => {
  const linter = new Linter();
  for (const f of readdirSync(OUT).filter(f => f.endsWith('.mjs'))) {
    const msgs = linter.verify(readFileSync(join(OUT, f), 'utf8'), {
      languageOptions: { ecmaVersion: 2024, sourceType: 'module', globals: globals.node },
      rules: { 'no-undef': 'error', 'no-unused-vars': 'error' }
    });
    assert.deepEqual(
      msgs.map(m => `${f}:${m.line} ${m.message}`),
      []
    );
  }
});
