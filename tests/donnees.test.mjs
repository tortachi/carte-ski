// Cohérence des données : data.json, graph.json et corrections du plan officiel (sans navigateur).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadConstants, readJSON } from './aide.mjs';
import { NAVETTES_NUIT, NUIT_VALABLE } from '../js/base/navettes-nuit.js';
import { NOUVEAUTES } from '../js/base/nouveautes.js';

const D = readJSON('data.json');
const G = readJSON('graph.json');
const C = await loadConstants();
const pisteKeys = new Set(D.pistes.map(p => C.cle(C.PLAN_NOMS[p.id] || p.n || '')).filter(Boolean));
const liftKeys = new Set(D.lifts.map(l => C.cle(l.n)));

test('data.json : pistes, remontées et points bien formés', () => {
  const ids = new Set();
  for (const p of D.pistes) {
    assert.ok(!ids.has(p.id), `identifiant en double : ${p.id}`);
    ids.add(p.id);
    assert.ok(['v', 'b', 'r', 'n', 'f', 'h'].includes(p.c), `couleur inconnue pour ${p.id}`);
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
  for (const t of ['sante', 'loc', 'park', 'com', 'dab', 'dae', 'stat', 'util']) {
    const L = D.pois.filter(o => o.t === t);
    assert.ok(L.length >= 4, `points « ${t} » manquants`);
    for (const o of L) assert.ok(o.n && o.sb, `nom ou genre manquant : ${o.id}`);
  }
});

test('data.json : les anciens identifiants pointent vers des pistes existantes', () => {
  const ids = new Set([...[...D.pistes, ...D.lifts, ...D.pois].map(x => x.id), ...C.POINTS_AJOUTES.map(p => p[0])]);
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

test('plan officiel : télésièges à pinces fixes ralentis (pas les autres), piste Rosset bleue', () => {
  const { pistes, lifts, pois } = structuredClone(D);
  C.corrigerAvecPlan(pistes, lifts, pois);
  const vitesse = n => lifts.find(l => l.t === 'Télésiège' && l.n === n).v;
  for (const n of ['Grand Huit', 'Grand Pré', 'Datcha', 'Aiguille Percée']) assert.equal(vitesse(n), 2.3, n);
  assert.equal(vitesse('Tommeuses'), 5);
  assert.deepEqual([...new Set(pistes.filter(p => p.n === 'Rosset').map(p => p.c))], ['b']);
});

test('plan officiel : chaque nom corrigé existe dans les données', () => {
  const miss = [];
  const piste = n => pisteKeys.has(n) || miss.push('piste ' + n);
  const lift = n => liftKeys.has(n) || miss.push('remontée ' + n);
  Object.keys(C.PLAN_COULEUR).forEach(piste);
  C.PLAN_NATURIDE.forEach(piste);
  C.PLAN_CACHEES.forEach(lift);
  C.PLAN_DIFFICILES.forEach(lift);
  C.PLAN_PINCES_FIXES.forEach(lift);
  Object.values(C.PLAN_DEBUTANTS).flat().forEach(lift);
  Object.values(C.PLAN_DERNIERES).flat().forEach(lift);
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
  const ids = new Set(D.lifts.map(l => l.id));
  for (const [id, h] of Object.entries(S.fermetures)) {
    assert.ok(ids.has(id), 'fermetures : remontée inconnue ' + id);
    assert.match(h, /^1[3-7]:[0-5]\d$/, id);
  }
  for (const h of [S.ouverture, S.departMax, S.liaisons, S.fermeture, S.navettes])
    assert.match(h, /^([01]\d|2[0-3]):[0-5]\d$/);
  assert.equal(S.sejour, null, 'dépôt public : chacun saisit ses dates dans l’appli');
  for (const sens of [S.trainViolet.versVal, S.trainViolet.versTignes]) {
    const m = sens.map(C.enMinutes);
    assert.ok(
      m.every((x, i) => x !== null && (i === 0 || x > m[i - 1])),
      'horaires du train non triés'
    );
  }
  assert.ok(C.enMinutes(S.liaisons) <= C.enMinutes(S.fermeture), 'les liaisons ferment après les autres remontées');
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

// Chaque fermeture de saison.js vise une remontée de data.json : une faute de frappe dans l'identifiant ferait
// qu'aucune heure ne serait appliquée, sans erreur visible.
test('saison.js : chaque fermeture par remontée vise une remontée de data.json', async () => {
  const { SAISON } = await import('../js/base/saison.js');
  const ids = new Set(D.lifts.map(l => l.id));
  const absents = [...Object.keys(SAISON.fermetures), ...Object.keys(SAISON.fermeturesPietons)].filter(
    id => !ids.has(id)
  );
  assert.deepEqual(absents, []);
});

// Une couleur trop facile envoie un débutant sur une piste trop dure : les deux « Signal » portent le même nom.
test('plan officiel : Signal du Fornet noire, Signal du Palet bleue, Pitots verte, Traversée du Rogoney bleue', () => {
  const E = { P: structuredClone(D.pistes), L: structuredClone(D.lifts), O: [] };
  C.corrigerAvecPlan(E.P, E.L, E.O);
  const couleur = id => E.P.find(p => p.id === id).c;
  assert.equal(couleur('p:signal#2'), 'n', 'Fornet');
  assert.equal(couleur('p:signal'), 'b', 'Palet');
  assert.equal(couleur('p:pitots'), 'v');
  assert.equal(couleur('p:traversee du rogoney'), 'b');
  assert.equal(couleur('p:traversee du rogoney#2'), 'b');
});

test('plan officiel : Myrtilles, Buis, Bergerie et Stade Olympique, avec leur couleur', () => {
  const P = structuredClone(D.pistes);
  C.corrigerAvecPlan(P, structuredClone(D.lifts), []);
  for (const id of Object.keys(C.PLAN_NOMS))
    assert.ok(
      P.some(p => p.id === id),
      id + ' absente de data.json'
    );
  const couleurs = n => P.filter(p => p.n === n).map(p => p.c);
  assert.deepEqual(couleurs('Myrtilles'), ['v']);
  assert.deepEqual(couleurs('Buis'), ['v']);
  assert.deepEqual(couleurs('Bergerie'), ['b']);
  assert.deepEqual(couleurs('Stade Olympique'), ['n']);
});
test('Face de Bellevarde et Stade Olympique : la première rejoint la seconde, qui descend au village', () => {
  const noeuds = id => {
    const i = D.pistes.findIndex(p => p.id === id),
      s = new Set();
    for (let k = 0; k < G.e.length; k += 5) if (G.e[k + 2] === 0 && G.e[k + 3] === i) s.add(G.e[k]).add(G.e[k + 1]);
    return s;
  };
  const face = noeuds('p:face de bellevarde'),
    stade = noeuds('p:stade olympique');
  const communs = [...face].filter(n => stade.has(n));
  assert.equal(communs.length, 1, 'une seule jonction');
  assert.ok(Math.min(...[...stade].map(n => G.z[n])) < 1845, 'arrive au village');
  assert.ok(
    [...face].every(n => G.z[n] >= G.z[communs[0]]),
    'la Face est au-dessus'
  );
});

test('navettes du soir : départs croissants de 19 h à 6 h, chaque liaison dans les deux sens', () => {
  assert.ok(NUIT_VALABLE.du < NUIT_VALABLE.au);
  const cles = NAVETTES_NUIT.map(l => l.de + '>' + l.a);
  assert.equal(new Set(cles).size, cles.length);
  for (const l of NAVETTES_NUIT) {
    assert.ok(cles.includes(l.a + '>' + l.de), `retour absent : ${l.a} → ${l.de}`);
    assert.ok(l.duree >= 3 && l.duree <= 30, `durée ${l.de} → ${l.a}`);
    for (const d of [l.semaine, l.weekend || l.semaine]) {
      assert.ok(d.length && d[0] >= 1140 && d[d.length - 1] <= 1800);
      assert.ok(d.every((x, i) => !i || x > d[i - 1]));
    }
  }
});
