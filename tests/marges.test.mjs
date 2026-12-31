// Marges avant fermeture, trajets sans plats ou presque sans ski, files d'attente, forfait (Node, sans navigateur)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readJSON } from './aide.mjs';
import { corrigerAvecPlan } from '../js/base/plan-officiel.js';
import { attentesDeLaTrace, attentesParHeure, attenteVers, departCharge, pleinMidi } from '../js/logique/affluence.js';
import { estPlat } from '../js/logique/gouts.js';
import { plusCourtChemin } from '../js/logique/itineraire.js';
import { margesRemontees, plusCourte } from '../js/logique/marges.js';
import { compacterReseau, noeudsVillage, reparerReseau } from '../js/logique/reseau.js';

const D = readJSON('data.json');
corrigerAvecPlan(D.pistes, D.lifts, D.pois);
const G = compacterReseau(reparerReseau(readJSON('graph.json'), D.pistes, D.lifts));
const donnees = {
  pistes: D.pistes,
  remontees: D.lifts,
  reglages: { pace: 1, wait: 6, close: '16:45', link: '16:15', nobus: true }
};
const village = v => noeudsVillage(G, D.lifts, v);
const calcul = (a, b, dep, opt) => plusCourtChemin(G, donnees, village(a), village(b), dep, 3, opt);

test('marge : partir plus tard que la marge la plus courte, et ce trajet ne passe plus', () => {
  const R = calcul('claret', 'val', 930),
    m = plusCourte(margesRemontees(G, R, donnees));
  assert.ok(m.reste > 0);
  const prises = r => new Set(r?.path.filter(j => G.ty[j] === 1).map(j => G.rf[j]));
  const tard = calcul('claret', 'val', 930 + m.reste + 2);
  assert.ok(!prises(tard).has(m.i) || tard.t > R.t, 'la remontée la plus juste est ratée');
  assert.ok(prises(calcul('claret', 'val', 930 + m.reste - 1)).has(m.i), 'dans la marge, elle passe encore');
});
test('marge : une remontée fermée plus tôt ce jour-là raccourcit la marge', () => {
  const R = calcul('claret', 'val', 800),
    [m] = margesRemontees(G, R, donnees),
    fin = new Float64Array(D.lifts.length).fill(-1);
  fin[m.i] = 840;
  const [n] = margesRemontees(G, R, { ...donnees, ouv: { fin } });
  assert.equal(n.ferme, 840);
  assert.ok(n.reste < m.reste);
  assert.equal(plusCourte([]), null);
});
const PAIRES = [
  ['daille', 'claret'],
  ['claret', 'val'],
  ['fornet', 'lac'],
  ['val', 'brev'],
  ['brev', 'val']
];
const metres = (R, garder) => R.path.reduce((s, j) => s + (garder(j) ? G.ln[j] : 0), 0);
test('sans longs plats, et le moins de ski possible : jamais pire que le plus rapide', () => {
  let plats = 0,
    ski = 0;
  for (const [a, b] of PAIRES) {
    const R = calcul(a, b, 570),
      P = calcul(a, b, 570, { gout: 'plats' }),
      S = calcul(a, b, 570, { gout: 'peuski' }),
      plat = r => metres(r, j => estPlat(G, j)),
      skis = r => metres(r, j => G.ty[j] === 0);
    assert.ok(plat(P) <= plat(R) + 1, `${a} → ${b} : ${plat(P)} m de plat au lieu de ${plat(R)}`);
    assert.ok(skis(S) <= skis(R) + 1, `${a} → ${b} : ${skis(S)} m à skis au lieu de ${skis(R)}`);
    plats += plat(R) - plat(P);
    ski += skis(R) - skis(S);
  }
  assert.ok(plats > 200 && ski > 1000, `gagnés : ${plats} m de plat, ${ski} m de ski`);
});
test('le moins de ski possible : les redescentes des piétons servent, seulement dans ce cas', () => {
  const i = D.lifts.findIndex((l, k) => l.descP && G.lift[k]),
    [bas, haut] = G.lift[i],
    R = gout => plusCourtChemin(G, donnees, [haut], [bas], 700, 3, { gout }),
    enCabine = r => !!r?.path.some(j => G.ty[j] === 3 && G.rf[j] === i);
  assert.ok(enCabine(R('peuski')));
  assert.ok(!enCabine(R('rapide')));
});

const ligne = { n: 'Fresse', t: 'Télésiège', L: 3000, s: [0, 0, 0, 300] };
/** Arrive de loin, attend, puis monte à 5 m/s. */
const passage = (t, attente) => {
  const p = [[t - 60, 0, -40, 8]];
  for (let k = 0; k <= attente; k += 20) p.push([t + k, 0.3, 0, 8]);
  for (let k = 1; k <= 60; k++) p.push([t + attente + k * 10, 0, k * 5, 8]);
  return p;
};
test('file d’attente : durée mesurée au pied, par heure, et rien sans passage à cette heure', () => {
  const l = [...attentesDeLaTrace(passage(34200, 600), [ligne]), ...attentesDeLaTrace(passage(50400, 60), [ligne])];
  assert.deepEqual(attentesParHeure(l, 'Fresse'), [
    { heure: 9, min: 10 },
    { heure: 14, min: 1 }
  ]);
  assert.deepEqual(attenteVers(l, 'Fresse', 580), { min: 10, fois: 1 });
  assert.equal(attenteVers(l, 'Fresse', 700), null);
  assert.equal(attenteVers(l, 'Autre', 580), null);
  // une heure à la terrasse d'à côté n'est pas une file
  assert.deepEqual(attentesDeLaTrace(passage(43200, 3600), [ligne]), []);
});
test('heures chargées : matin au village et midi, pas à 11 h 30 ni à 14 h', () => {
  assert.deepEqual([535, 560, 640].map(departCharge), [false, true, false]);
  assert.deepEqual([690, 750, 840].map(pleinMidi), [false, true, false]);
});
