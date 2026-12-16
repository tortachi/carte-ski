// Cohérence des données : data.json, graph.json et corrections du plan officiel (sans navigateur).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadConstants, readJSON } from './aide.mjs';

const D = readJSON('data.json');
const G = readJSON('graph.json');
const C = loadConstants();
const pisteKeys = new Set(D.pistes.filter(p => p.n).map(p => C.key(p.n)));
const liftKeys = new Set(D.lifts.map(l => C.key(l.n)));

test('data.json : pistes, remontées et points bien formés', () => {
  const ids = new Set();
  for (const p of D.pistes) {
    assert.ok(!ids.has(p.id), `identifiant en double : ${p.id}`);
    ids.add(p.id);
    assert.ok(['v', 'b', 'r', 'n', 'f'].includes(p.c), `couleur inconnue pour ${p.id}`);
    assert.ok(Array.isArray(p.s) && p.s.length, `tracé vide : ${p.id}`);
    for (const s of p.s)
      assert.ok(s.length >= 4 && s.length % 2 === 0 && s.every(Number.isFinite), `tracé abîmé : ${p.id}`);
  }
  for (const l of D.lifts) {
    assert.ok(!ids.has(l.id), `identifiant en double : ${l.id}`);
    ids.add(l.id);
    assert.ok(l.s.length >= 4 && l.s.every(Number.isFinite), `tracé abîmé : ${l.id}`);
    assert.ok(l.v > 0, `vitesse absente : ${l.id}`);
  }
  for (const o of D.pois) {
    assert.ok(!ids.has(o.id), `identifiant en double : ${o.id}`);
    ids.add(o.id);
    assert.ok(Number.isFinite(o.x) && Number.isFinite(o.y), `position abîmée : ${o.id}`);
  }
});

test('data.json : les anciens identifiants pointent vers des pistes existantes', () => {
  const ids = new Set([...D.pistes, ...D.lifts, ...D.pois].map(x => x.id));
  for (const [from, to] of Object.entries(D.old)) assert.ok(ids.has(to), `${from} → ${to} introuvable`);
});

test('graph.json : réseau cohérent', () => {
  const N = G.z.length;
  assert.equal(G.n.length, 2 * N);
  assert.equal(G.e.length % 5, 0);
  for (let i = 0; i < G.e.length; i += 5) {
    const [a, b, t, r, L] = G.e.slice(i, i + 5);
    assert.ok(a >= 0 && a < N && b >= 0 && b < N, `arête ${i / 5} : nœud hors réseau`);
    assert.ok(t >= 0 && t <= 6, `arête ${i / 5} : type ${t} inconnu`);
    if (t === 0 || t === 5) assert.ok(r < D.pistes.length, `arête ${i / 5} : piste ${r} inconnue`);
    if (t === 1 || t === 3) assert.ok(r < D.lifts.length, `arête ${i / 5} : remontée ${r} inconnue`);
    assert.ok(L >= 0, `arête ${i / 5} : longueur négative`);
  }
});

test('plan officiel : chaque nom corrigé existe dans les données', () => {
  const miss = [];
  const piste = n => pisteKeys.has(n) || miss.push('piste ' + n);
  const lift = n => liftKeys.has(n) || miss.push('remontée ' + n);
  Object.keys(C.PLAN_COL).forEach(piste);
  C.PLAN_NAT.forEach(piste);
  C.PLAN_HIDE.forEach(lift);
  C.PLAN_HARD.forEach(lift);
  Object.values(C.PLAN_BEG).flat().forEach(lift);
  Object.values(C.PLAN_LAST).flat().forEach(lift);
  C.LINK.forEach(lift);
  C.SERV.forEach(([n]) => lift(n));
  for (const [a, , , to] of C.PLAN_JOIN) {
    piste(a);
    (to[0] === 'l' ? lift : piste)(to[1]);
  }
  // les villages désignent leurs remontées par leur nom exact
  const liftNames = new Set(D.lifts.map(l => l.n));
  for (const [, , stations] of C.VILLAGES) stations.forEach(s => liftNames.has(s) || miss.push('remontée ' + s));
  assert.deepEqual(miss, []);
});

test('saison : horaires valides', () => {
  const S = C.SAISON;
  for (const h of [S.ouverture, S.departMax, S.liaisons, S.fermeture, S.navettes])
    assert.match(h, /^([01]\d|2[0-3]):[0-5]\d$/);
  assert.ok(S.sejour.du <= S.sejour.au, 'le séjour finit avant de commencer');
  for (const sens of [S.trainViolet.versVal, S.trainViolet.versTignes]) {
    const m = sens.map(C.toMin);
    assert.ok(
      m.every((x, i) => x !== null && (i === 0 || x > m[i - 1])),
      'horaires du train non triés'
    );
  }
  assert.ok(C.toMin(S.liaisons) <= C.toMin(S.fermeture), 'les liaisons ferment après les autres remontées');
});

test('saison : fermetures par remontée valides', () => {
  const S = C.SAISON;
  assert.ok(S.remontees && typeof S.remontees === 'object', 'remontees: {} manquant dans js/00-saison.js');
  for (const [n, h] of Object.entries(S.remontees)) {
    assert.ok(liftKeys.has(C.key(n)), `remontée inconnue dans SAISON.remontees : ${n}`);
    assert.match(h, /^([01]\d|2[0-3]):[0-5]\d$/, `heure invalide pour ${n}`);
  }
  // la plus tôt des deux heures l'emporte
  const fermeTot = Object.keys(C.LIFT_CLOSE)[0];
  if (fermeTot) {
    const l = { n: fermeTot };
    assert.equal(C.liftCloseMin(l, 23 * 60, 23 * 60), C.LIFT_CLOSE[fermeTot]);
    assert.equal(C.liftCloseMin(l, 60, 60), 60);
  }
  assert.equal(C.liftCloseMin({ n: 'Borsat' }, 1005, 975), 975, 'une liaison garde l’heure des liaisons');
  assert.equal(C.liftCloseMin({ n: 'Olympique' }, 1005, 975), 1005);
});

test('dépôt public : pas de logement personnel dans les réglages de saison', () => {
  assert.equal(C.SAISON.maison, null, 'mettre maison: null dans js/00-saison.js et régler la maison dans l’appli');
});

test('heure de Paris : juste toute l’année, y compris les nuits de changement d’heure', () => {
  const iso = (d, h) => new Date(C.parisTime(d, h * 3600)).toISOString().slice(0, 16);
  assert.equal(iso('2027-01-15', 9), '2027-01-15T08:00'); // hiver : UTC+1
  assert.equal(iso('2027-07-15', 9), '2027-07-15T07:00'); // été : UTC+2
  assert.equal(iso('2027-03-28', 1), '2027-03-28T00:00'); // passage à l'heure d'été (2 h → 3 h)
  assert.equal(iso('2027-03-28', 3), '2027-03-28T01:00');
  assert.equal(iso('2027-10-31', 1), '2027-10-30T23:00'); // retour à l'heure d'hiver (3 h → 2 h)
  assert.equal(iso('2027-10-31', 4), '2027-10-31T03:00');
  // aller-retour : un instant redonne son jour et son heure à Paris
  for (const d of ['2027-03-27', '2027-03-28', '2027-10-31'])
    for (let h = 0; h < 24; h++) {
      if (d === '2027-03-28' && h === 2) continue; // 2 h n'existe pas ce jour-là
      const t = C.parisTime(d, h * 3600 + 600);
      assert.deepEqual([C.dayOf(t), C.secOf(t)], [d, h * 3600 + 600], `${d} ${h} h 10`);
    }
});
