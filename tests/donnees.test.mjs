// Cohérence des données : data.json, graph.json et corrections du plan officiel (sans navigateur).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadConstants, readJSON } from './aide.mjs';
import { NOUVEAUTES } from '../js/base/nouveautes.js';

const D = readJSON('data.json');
const G = readJSON('graph.json');
const C = await loadConstants();
// noms des pistes tels que l'appli les affiche (certains noms d'OSM sont remplacés par ceux du plan)
const pisteKeys = new Set(
  D.pistes
    .map(p => C.PLAN_NOMS_TRONCONS[p.id] || (p.n && (C.PLAN_NOMS[C.cle(p.n)] || p.n)))
    .filter(Boolean)
    .map(C.cle)
);
const liftKeys = new Set(D.lifts.map(l => C.cle(l.n)));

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
  Object.keys(C.PLAN_NOMS).forEach(n => D.pistes.some(p => p.n && C.cle(p.n) === n) || miss.push('piste OSM ' + n));
  Object.keys(C.PLAN_COULEUR).forEach(piste);
  C.PLAN_NATURIDE.forEach(piste);
  C.PLAN_CACHEES.forEach(lift);
  C.PLAN_DIFFICILES.forEach(lift);
  Object.values(C.PLAN_DEBUTANTS).flat().forEach(lift);
  Object.values(C.PLAN_DERNIERES).flat().forEach(lift);
  // tronçons nommés : identifiants de data.json encore sans nom dans OSM (sinon, retirer la ligne)
  Object.keys(C.PLAN_NOMS_TRONCONS).forEach(
    id => D.pistes.some(p => p.id === id && !p.n) || miss.push('tronçon sans nom ' + id)
  );
  Object.keys(C.PLAN_PLACES).forEach(lift);
  Object.keys(C.SAISON.pietons.remontees).forEach(lift);
  C.REMONTEES_LIAISON.forEach(lift);
  C.SERVICES.forEach(([n]) => lift(n));
  for (const [a, , , to] of C.PLAN_JONCTIONS) {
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
    const m = sens.map(C.enMinutes);
    assert.ok(
      m.every((x, i) => x !== null && (i === 0 || x > m[i - 1])),
      'horaires du train non triés'
    );
  }
  assert.ok(C.enMinutes(S.liaisons) <= C.enMinutes(S.fermeture), 'les liaisons ferment après les autres remontées');
  // heures de chaque remontée (npm run horaires) : une remontée de data.json, des heures valides
  for (const [n, h] of Object.entries(S.horaires)) {
    assert.ok(liftKeys.has(n), `horaires : remontée ${n} absente de data.json`);
    assert.ok(Array.isArray(h) && h.length === 2, `horaires : ${n} sans [ouverture, fermeture]`);
    for (const x of h) assert.match(x, /^([01]\d|2[0-3]):[0-5]\d$/, `horaires : heure de ${n}`);
    assert.ok(C.enMinutes(h[0]) < C.enMinutes(h[1]), `horaires : ${n} ferme avant d'ouvrir`);
  }
  // durées réelles des remontées : une remontée de data.json, une vitesse plausible (0,5 à 13 m/s)
  for (const [n, s] of Object.entries(C.DUREES_REMONTEES)) {
    const l = D.lifts.find(l => C.cle(l.n) === n);
    assert.ok(l, `DUREES_REMONTEES : remontée ${n} absente de data.json`);
    assert.ok(l.L / s > 0.5 && l.L / s < 13, `DUREES_REMONTEES : vitesse de ${n} (${(l.L / s).toFixed(1)} m/s)`);
  }
});

test('dépôt public : pas de logement personnel dans les réglages de saison', () => {
  assert.equal(C.SAISON.maison, null, 'mettre maison: null dans js/base/saison.js et régler la maison dans l’appli');
});

test('heure de Paris : juste toute l’année, y compris les nuits de changement d’heure', () => {
  const iso = (d, h) => new Date(C.heureParis(d, h * 3600)).toISOString().slice(0, 16);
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
      const t = C.heureParis(d, h * 3600 + 600);
      assert.deepEqual([C.jourDe(t), C.secondesDe(t)], [d, h * 3600 + 600], `${d} ${h} h 10`);
    }
});

test('nouveautés : dates valides, la plus récente en premier, au moins un point chacune', () => {
  assert.ok(NOUVEAUTES.length > 0);
  NOUVEAUTES.forEach((n, i) => {
    assert.match(n.jour, /^\d{4}-\d{2}-\d{2}$/, n.jour);
    assert.ok(!isNaN(new Date(n.jour + 'T12:00Z').getTime()), n.jour);
    assert.ok(i === 0 || NOUVEAUTES[i - 1].jour > n.jour, `${n.jour} : dates dans l'ordre, sans doublon`);
    assert.ok(n.points.length > 0 && n.points.every(p => typeof p === 'string' && p.trim() && p.length <= 160), n.jour);
  });
});
