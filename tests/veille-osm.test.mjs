// Veille OSM (tools/veille-osm.mjs) : comparaison et rapport, sur une petite réponse Overpass inventée (sans réseau).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { photo, comparer, rapport, REQUETE } from '../tools/veille-osm.mjs';

const geo = (...pts) => pts.map(([lon, lat]) => ({ lon, lat }));
const osm = elements => ({ elements });
const piste = (id, tags, g) => ({ type: 'way', id, tags: { 'piste:type': 'downhill', ...tags }, geometry: g });
const G1 = geo([6.9, 45.45], [6.91, 45.44]);

test('veille OSM : requête limitée à l’emprise de la carte', () => {
  assert.match(REQUETE, /piste:type"="downhill"\]\(45\.385,6\.84,45\.535,7\.11\)/);
  assert.match(REQUETE, /out tags geom/);
});

test('veille OSM : ajouts, retraits et modifications', () => {
  const avant = photo(
    osm([
      piste(1, { name: 'Chardons', 'piste:difficulty': 'intermediate' }, G1),
      piste(2, { name: 'Vieille piste' }, G1),
      { type: 'way', id: 3, tags: { aerialway: 'chair_lift', name: 'Boisses' }, geometry: G1 }
    ])
  );
  const apres = photo(
    osm([
      piste(1, { name: 'Chardons', 'piste:difficulty': 'advanced' }, G1),
      piste(4, { name: 'Nouvelle' }, G1),
      {
        type: 'way',
        id: 3,
        tags: { aerialway: 'gondola', name: 'Boisses' },
        geometry: geo([6.9, 45.45], [6.93, 45.43])
      }
    ])
  );
  const c = comparer(avant, apres);
  assert.deepEqual(
    c.ajouts.map(([id]) => id),
    ['w4']
  );
  assert.deepEqual(
    c.retraits.map(([id]) => id),
    ['w2']
  );
  assert.deepEqual(
    c.modifs.map(([id]) => id),
    ['w1', 'w3']
  );
  const txt = rapport(
    c,
    { piste: new Set(['chardons']), remontée: new Set(['boisses']), sansType: s => s.toLowerCase() },
    'test'
  );
  assert.match(txt, /difficulté : « intermediate » → « advanced »/);
  assert.match(txt, /type : « chair_lift » → « gondola »/);
  assert.match(txt, /tracé déplacé/);
  assert.match(
    txt,
    /Chardons\*\* \(advanced\) \[w1\]\(https:\/\/www\.openstreetmap\.org\/way\/1\) — \*\*dans data\.json\*\*/
  );
});

test('veille OSM : rien de changé, rien à signaler', () => {
  const p = photo(osm([piste(1, { name: 'Chardons' }, G1)]));
  const c = comparer(p, p);
  assert.match(rapport(c, { piste: new Set(), remontée: new Set(), sansType: s => s }, 'test'), /Aucun changement/);
});
