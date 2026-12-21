// Validation de data.json et graph.json : identifiants uniques, références valides, longueurs cohérentes.
// Ne lance pas de navigateur. Une exception connue est listée nommément, pour qu'elle reste visible.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const lire = f => JSON.parse(readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'));
const data = lire('data.json');
const graph = lire('graph.json');
const N = graph.z.length;
const M = graph.e.length / 5;
const TYPES = new Set([0, 1, 2, 3, 4, 5, 6, 7]);
// Piste « Retour Lavachet » : une liaison de longueur nulle entre deux nœuds de mêmes coordonnées (arêtes 272-273).
const EXCEPTIONS_LONGUEUR_NULLE = new Set([272, 273]);

test('graph : tableaux cohérents (2 coordonnées par nœud, 5 nombres par arête)', () => {
  assert.equal(graph.n.length, 2 * N, 'coordonnées : deux par nœud');
  assert.equal(graph.e.length % 5, 0, 'arêtes : cinq nombres chacune');
  assert.ok(graph.n.every(Number.isFinite), 'coordonnées finies');
  assert.ok(graph.z.every(Number.isFinite), 'altitudes finies');
});

test('graph : nœuds, types et références des arêtes valides', () => {
  const erreurs = [];
  for (let i = 0; i < M; i++) {
    const [a, b, t, r, l] = graph.e.slice(i * 5, i * 5 + 5);
    if (a < 0 || a >= N || b < 0 || b >= N) erreurs.push(`arête ${i} : nœud hors limites`);
    if (!TYPES.has(t)) erreurs.push(`arête ${i} : type ${t} inconnu`);
    if (t === 1 || t === 3) {
      if (!(r >= 0 && r < data.lifts.length)) erreurs.push(`arête ${i} : remontée ${r} absente de data.json`);
    }
    if (t === 0 || t === 5) {
      if (!(r >= 0 && r < data.pistes.length)) erreurs.push(`arête ${i} : piste ${r} absente de data.json`);
    }
    if (!Number.isFinite(l) || l < 0) erreurs.push(`arête ${i} : longueur ${l} invalide`);
  }
  assert.deepEqual(erreurs, []);
});

test('graph : longueur nulle seulement pour les liaisons à pied, navettes, trains et exceptions connues', () => {
  const suspectes = [];
  for (let i = 0; i < M; i++) {
    const [, , t, , l] = graph.e.slice(i * 5, i * 5 + 5);
    if (l === 0 && ![2, 4, 6].includes(t) && !EXCEPTIONS_LONGUEUR_NULLE.has(i))
      suspectes.push(`arête ${i} (type ${t})`);
    if (t === 1 || t === 3) assert.ok(l > 0, `remontée arête ${i} : longueur nulle`);
  }
  assert.deepEqual(suspectes, []);
});

test('data : identifiants uniques, couleurs de pistes autorisées, longueurs positives', () => {
  const ids = data.pistes.map(p => p.id);
  assert.equal(new Set(ids).size, ids.length, 'identifiants de pistes uniques');
  const idsR = data.lifts.map(l => l.id);
  assert.equal(new Set(idsR).size, idsR.length, 'identifiants de remontées uniques');
  const couleurs = new Set(['v', 'b', 'r', 'n', 'h']);
  for (const p of data.pistes) {
    assert.ok(couleurs.has(p.c), `${p.id} : couleur ${p.c} inconnue`);
    assert.ok(p.L > 0, `${p.id} : longueur ${p.L} non positive`);
  }
});
