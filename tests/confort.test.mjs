// Calculs ajoutés : froid ressenti, dépenses, plats, passages, pauses, séjours, préférences (Node, sans navigateur)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { directionVent, leverCoucher, ressenti, tenue, versantAbrite } from '../js/logique/confort.js';
import { centimes, comptes } from '../js/logique/depenses.js';
import { dureePiste, plusLongPlat } from '../js/logique/detail-piste.js';
import { poids } from '../js/logique/gouts.js';
import { attentes, passagesPiste } from '../js/logique/passages.js';
import { sansPause } from '../js/logique/pause.js';
import { regrouperSejours } from '../js/logique/sejours.js';
import { morceauxVitesse } from '../js/logique/vitesse.js';

test('froid ressenti : table d’Environnement Canada, et rien sans vent ni au-dessus de 10 °C', () => {
  assert.equal(Math.round(ressenti(-10, 30)), -20);
  assert.equal(Math.round(ressenti(0, 20)), -5);
  assert.equal(ressenti(-10, 0), -10);
  assert.equal(ressenti(15, 50), 15);
  assert.equal(tenue(-25, 5, 3).length, 3);
});
test('vent : il vient du nord-ouest, le versant sud-est est abrité', () => {
  assert.equal(directionVent(315), 'du nord-ouest');
  assert.equal(versantAbrite(315), 'sud-est');
  assert.equal(directionVent(359), 'du nord');
});
test('lever et coucher : solstice d’hiver et été, heure de Paris', () => {
  const h = leverCoucher('2026-12-21'),
    m = leverCoucher('2027-04-10');
  assert.ok(Math.abs(h.lever - 492) < 6 && Math.abs(h.coucher - 1010) < 6, JSON.stringify(h)); // 8 h 12, 16 h 50
  assert.ok(m.lever < 430 && m.coucher > 1200, JSON.stringify(m));
});
test('dépenses : montants lus, comptes justes au centime', () => {
  assert.equal(centimes('12,50 €'), 1250);
  assert.equal(centimes('1 200'), 120000);
  for (const x of ['', '0', '-3', '1,234', 'abc']) assert.equal(centimes(x), null);
  const c = comptes(
    ['A', 'B', 'C'],
    [
      { q: 'A', c: 1000, n: '' },
      { q: 'B', c: 1, n: '' }
    ]
  );
  assert.equal(
    c.soldes.reduce((a, x) => a + x.s, 0),
    0
  );
  assert.equal(
    c.virements.filter(v => v.a === 'A').reduce((a, v) => a + v.c, 0),
    c.soldes[0].s
  );
  assert.ok(c.virements.length <= 2);
  assert.deepEqual(comptes([], []).virements, []);
});
test('piste : long plat et durée', () => {
  assert.equal(plusLongPlat([200, 150, 148, 146, 100], 800), 400);
  assert.equal(plusLongPlat([200, 150, 100], 800), 0);
  assert.equal(plusLongPlat(undefined, 800), 0);
  assert.equal(dureePiste({ c: 'b', L: 1000 }, 1), 180);
});
test('préférences : une noire attire ou repousse selon le choix', () => {
  assert.ok(poids('noires', 0, 60, 600, undefined, 'n') < poids('noires', 0, 60, 600, undefined, 'b'));
  assert.ok(poids('douces', 0, 60, 600, undefined, 'n') > poids('douces', 0, 60, 600, undefined, 'b'));
});
// piste droite de 1 km (100 unités) descendue en 100 s, après 5 min au bord du haut
const piste = { n: 'p:x', t: '', L: 1000, s: [0, 0, 100, 0] };
test('passages : durée d’un bout à l’autre ; rien en remontant', () => {
  const pts = Array.from({ length: 21 }, (_, i) => [i * 5, i * 5, 0]);
  assert.equal(passagesPiste(pts, piste).length, 1);
  assert.ok(Math.abs(passagesPiste(pts, piste)[0] - 95) <= 10);
  assert.equal(
    passagesPiste(
      pts.map(([t, x]) => [t, 100 - x, 0]),
      piste
    ).length,
    0
  );
});
test('attente : temps passé au pied de la remontée avant de monter', () => {
  const l = { n: 'Test', t: 'Télésiège', L: 1000, s: [0, 0, 100, 0] },
    file = Array.from({ length: 31 }, (_, i) => [36000 + i * 10, 1, 0]),
    montee = Array.from({ length: 50 }, (_, i) => [36300 + (i + 1) * 5, 1 + (i + 1) * 2, 0]),
    [a] = attentes([[35000, 50, 50], ...file, ...montee], [l]);
  assert.equal(a.n, 'Test');
  assert.equal(a.h, 10);
  assert.ok(a.s >= 290 && a.s <= 320, String(a.s));
});
test('pause : dix minutes au même endroit remettent le compte à zéro', () => {
  const bouge = (t0, n) => Array.from({ length: n }, (_, i) => [t0 + i * 60, i * 20, 0]);
  assert.equal(sansPause(bouge(0, 91)), 5400);
  const arret = Array.from({ length: 16 }, (_, i) => [5400 + i * 60, 1800, 0]);
  assert.ok(sansPause([...bouge(0, 91), ...arret]) < 60);
  assert.equal(
    sansPause([
      [0, 0, 0],
      [4000, 0, 0]
    ]),
    0
  );
});
test('vitesse : morceaux de même allure, coupés à chaque trou', () => {
  const m = morceauxVitesse([...Array.from({ length: 10 }, (_, i) => [i * 5, i * 5, 0]), [500, 45, 0]]);
  assert.deepEqual(
    m.map(x => x.c),
    [1]
  ); // 36 km/h
  assert.deepEqual(morceauxVitesse([]), []);
});
test('séjours : une semaine sans ski sépare deux séjours', () => {
  assert.deepEqual(regrouperSejours(['2027-02-10', '2026-12-28', '2026-12-30']), [
    ['2027-02-10'],
    ['2026-12-28', '2026-12-30']
  ]);
});
