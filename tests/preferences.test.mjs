// Calculs purs des préférences, de la journée et du rythme (js/logique/), sans navigateur.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readJSON } from './aide.mjs';
import { corrigerAvecPlan } from '../js/base/plan-officiel.js';
import { detourParRemontee, descenteSkis } from '../js/logique/detour.js';
import { plusCourtChemin } from '../js/logique/itineraire.js';
import { enchainer, etapeSure } from '../js/logique/journee.js';
import { compacterReseau, noeudsVillage, reparerReseau } from '../js/logique/reseau.js';
import { casesDesPistes, mesurerDescentes, rythmeMesure, RYTHME_MAX } from '../js/logique/rythme.js';

const D = readJSON('data.json');
corrigerAvecPlan(D.pistes, D.lifts, D.pois);
const G = compacterReseau(reparerReseau(readJSON('graph.json'), D.pistes, D.lifts));
const donnees = {
  pistes: D.pistes,
  remontees: D.lifts,
  reglages: { pace: 1, wait: 6, close: '16:45', link: '16:15', nobus: false }
};
const village = v => noeudsVillage(G, D.lifts, v);
const PAIRES = [
  ['daille', 'claret'],
  ['val', '1800'],
  ['claret', 'val'],
  ['fornet', 'lac'],
  ['brev', 'val']
];
const calcul = (a, b, opt, dep = 570) => plusCourtChemin(G, donnees, village(a), village(b), dep, 3, opt);
const montees = R => R.path.filter(j => G.ty[j] === 1 || G.ty[j] === 3).length;

test('préférence : la durée annoncée reste la vraie, jamais plus courte que le plus rapide', () => {
  for (const [a, b] of PAIRES) {
    const rapide = calcul(a, b);
    assert.equal(calcul(a, b, { gout: 'rapide' }).t, rapide.t);
    for (const gout of ['descente', 'remontees', 'soleil']) {
      const R = calcul(a, b, { gout });
      assert.ok(R.t >= rapide.t - 1, `${a} → ${b} ${gout}`);
      const heures = R.path.map(j => R.dist[G.to[j]]);
      heures.forEach((h, i) => assert.ok(!i || h >= heures[i - 1], 'les heures avancent'));
    }
    assert.ok(montees(calcul(a, b, { gout: 'remontees' })) <= montees(rapide), `${a} → ${b}`);
  }
});

test('plus de descente : un détour utile, dans le temps permis, sans repasser au même endroit', () => {
  let gagnes = 0;
  for (const [a, b] of PAIRES) {
    const R = calcul(a, b),
      src = village(a),
      dst = village(b),
      max = R.t + 1800,
      T = detourParRemontee(
        G,
        R,
        src,
        dst,
        plusCourtChemin(G, donnees, src, [], 570, 3, { full: true }),
        max,
        (x, y, m) => plusCourtChemin(G, donnees, x, y, m, 3)
      );
    assert.ok(T.t <= max + 1);
    if (T !== R) {
      gagnes++;
      assert.ok(descenteSkis(G, T.path) >= descenteSkis(G, R.path) + 100);
      const vus = T.path.map(j => G.to[j]);
      assert.equal(new Set(vus).size, vus.length, 'aucun nœud deux fois');
      T.path.forEach((j, i) => assert.ok(!i || G.fr[j] === G.to[T.path[i - 1]], 'trajet d’un seul tenant'));
      assert.ok(Math.abs(T.dist[T.path.length ? G.to[T.path.at(-1)] : 0] - T.t) < 1);
    }
  }
  assert.ok(gagnes >= 3, `${gagnes} détours`);
});

test('éviter : une remontée ou une piste évitée ne sert plus', () => {
  for (const [a, b] of PAIRES) {
    const R = calcul(a, b),
      remontee = G.rf[R.path.find(j => G.ty[j] === 1)],
      piste = G.rf[R.path.find(j => G.ty[j] === 0)],
      evites = { pistes: new Set([piste]), remontees: new Set([remontee]) },
      E = calcul(a, b, { evites });
    if (!E) continue;
    assert.ok(E.t >= R.t);
    for (const j of E.path) {
      if (G.ty[j] === 0 || G.ty[j] === 5) assert.notEqual(G.rf[j], piste);
      if (G.ty[j] === 1 || G.ty[j] === 3) assert.notEqual(G.rf[j], remontee);
    }
  }
});

test('journée : pauses, heure voulue, retard, et arrêt au premier tronçon impossible', () => {
  const e = (v, pause = 0, h = null) => ({ v, n: v, pause, h }),
    dix = () => ({ t: 600 });
  const j = enchainer('a:', 540, [e('b:', 30), e('c:', 60, 750), e('d:')], dix);
  assert.deepEqual(
    j.map(t => [t.dep, t.arr, t.libre, t.quitter]),
    [
      [540, 550, 0, 580],
      [580, 590, 160, 810],
      [810, 820, 0, 820]
    ]
  );
  assert.equal(enchainer('a:', 750, [e('b:', 0, 740)], dix)[0].retard, 20);
  const coupee = enchainer('a:', 540, [e('b:'), e('c:'), e('d:')], (de, a) => (a === 'c:' ? null : dix()));
  assert.equal(coupee.length, 2);
  assert.equal(coupee[1].R, null);
});

test('journée : une étape abîmée dans le stockage est ignorée ou corrigée', () => {
  for (const x of [null, 3, {}, { v: 'x', n: 'a' }, { v: 'v:val' }, { v: 4, n: 'a' }]) assert.equal(etapeSure(x), null);
  assert.deepEqual(etapeSure({ v: 'v:val', n: 'Val', pause: 1e9, h: 5000 }), {
    v: 'v:val',
    n: 'Val',
    pause: 240,
    h: null
  });
  assert.equal(etapeSure({ v: 'v:val', n: 'Val', pause: 'a', h: 750 }).pause, 0);
});

/* Piste bleue inventée, droite, de 6 km ; altitude : elle descend quand x augmente */
const PISTES = [{ c: 'b', s: [[0, 0, 600, 0]] }],
  CASES = casesDesPistes(PISTES),
  mesure = points => mesurerDescentes(points, PISTES, CASES, x => 3000 - x);
const descente = (kmh, y = 0) =>
  Array.from({ length: Math.floor(6000 / ((kmh / 3.6) * 10)) + 1 }, (_, i) => [i * 10, i * (kmh / 3.6), y]);

test('rythme : comparé à la vitesse moyenne de la piste, et borné', () => {
  assert.equal(rythmeMesure(mesure(descente(20))), 1);
  assert.equal(rythmeMesure(mesure(descente(16))), 0.8);
  assert.equal(rythmeMesure(mesure(descente(60))), RYTHME_MAX);
  assert.equal(rythmeMesure(mesure(descente(20).slice(0, 40))), null, 'trop peu de ski');
});

test('rythme : ni remontée, ni hors-piste, ni longue pause ; un arrêt court compte', () => {
  const monte = descente(20)
    .reverse()
    .map((p, i) => [i * 10, p[1], p[2]]);
  assert.equal(mesure(monte).metres, 0);
  assert.equal(mesure(descente(20, 50)).metres, 0, 'à 500 m de la piste');
  const pause = duree => {
    const d = descente(20),
      m = 50,
      arret = Array.from({ length: duree / 10 }, (_, i) => [d[m][0] + (i + 1) * 10, d[m][1], 0]);
    return mesure([...d.slice(0, m + 1), ...arret, ...d.slice(m + 1).map(p => [p[0] + duree, p[1], p[2]])]);
  };
  const base = mesure(descente(20)).reel;
  assert.equal(pause(60).reel, base + 60);
  assert.equal(pause(1800).reel, base);
  const saut = descente(20);
  saut[60] = [saut[60][0], 9000, 0];
  assert.ok(Math.abs(rythmeMesure(mesure(saut)) - 1) < 0.06, 'un point GPS aberrant ne change rien');
});
