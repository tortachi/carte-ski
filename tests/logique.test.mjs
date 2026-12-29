// Tests unitaires du calcul de trajet (js/logique/), directement dans Node, sans navigateur : quelques
// millisecondes chacun, au lieu de démarrer Chromium. Les modules de js/logique/ ne dépendent que de leurs
// paramètres : on leur passe les données de data.json et graph.json, et des réglages choisis pour chaque test.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readJSON } from './aide.mjs';
import { ACCES_REMONTEES, corrigerAvecPlan, PLAN_JONCTIONS, VILLAGES } from '../js/base/plan-officiel.js';
import { projeter, rangPiste } from '../js/base/constantes.js';
import { cle } from '../js/base/outils.js';
import {
  compacterReseau,
  noeudProche,
  noeudsDepart,
  noeudsProches,
  noeudsVillage,
  reparerReseau
} from '../js/logique/reseau.js';
import { plusCourtChemin, retourPossible, TRAIN_VIOLET } from '../js/logique/itineraire.js';
import { cheminLisse, etiquettesVisibles, projeterSchema, simplifier } from '../js/logique/schema.js';
import { qualifierPositionGps, validerPositionGps } from '../js/logique/gps.js';
import { capEcran, regard } from '../js/logique/boussole.js';
import { ecart, preparerRecherche } from '../js/logique/recherche.js';
import { pastilleRetour, texteSansRetour } from '../js/logique/retour.js';

// données de l'appli, corrigées d'après le plan officiel comme au démarrage (js/etat.js)
const D = readJSON('data.json');
corrigerAvecPlan(D.pistes, D.lifts, D.pois);
const G = compacterReseau(reparerReseau(readJSON('graph.json'), D.pistes, D.lifts));
const REGLAGES = { pace: 1, wait: 6, close: '16:45', link: '16:15', nobus: false };
const donnees = (reglages = {}) => ({ pistes: D.pistes, remontees: D.lifts, reglages: { ...REGLAGES, ...reglages } });
const village = v => noeudsVillage(G, D.lifts, v);
const chemin = (src, dst, dep, lvl, reglages, opt) => plusCourtChemin(G, donnees(reglages), src, dst, dep, lvl, opt);

/* ---------- Un petit réseau inventé, où l'on connaît la bonne réponse ---------- */
// Nœuds 0 → 3. Deux chemins : 0 →(piste rouge, 1 000 m)→ 3, ou 0 →(piste bleue 500 m)→ 1 →(remontée)→ 2
// →(piste bleue 500 m)→ 3. Coordonnées et altitudes sans importance ici.
function petitReseau() {
  const e = [0, 3, 0, 0, 1000, 0, 1, 0, 1, 500, 1, 2, 1, 0, 300, 2, 3, 0, 1, 500];
  return compacterReseau({ n: [0, 0, 1, 0, 2, 0, 3, 0], z: [2000, 1900, 2200, 1800], e, stitched: 0, joins: 0 });
}
const PETIT = {
  pistes: [
    { c: 'r', n: 'Rouge' },
    { c: 'b', n: 'Bleue' }
  ],
  remontees: [{ n: 'Télésiège test', t: 'Télésiège', v: 5 }],
  reglages: REGLAGES
};

test('petit réseau : la rouge directe est plus rapide quand le niveau le permet', () => {
  const g = petitReseau();
  const r = plusCourtChemin(g, PETIT, [0], [3], 600, 2);
  // 1 000 m à 20 km/h = 180 s
  assert.equal(Math.round(r.t), 180);
  assert.deepEqual(
    r.path.map(j => g.ty[j]),
    [0]
  );
});

test('petit réseau : au niveau bleu, détour par la remontée (attente comprise)', () => {
  const g = petitReseau();
  const r = plusCourtChemin(g, PETIT, [0], [3], 600, 1);
  // 500 m de bleue (90 s) + 6 min d'attente + 300 m à 5 m/s (60 s) + 500 m de bleue (90 s)
  assert.equal(Math.round(r.t), 90 + 360 + 60 + 90);
  assert.deepEqual(
    r.path.map(j => g.ty[j]),
    [0, 1, 0]
  );
});

test('petit réseau : remontée fermée après l’heure de fermeture, donc aucun trajet au niveau bleu', () => {
  const g = petitReseau();
  assert.equal(plusCourtChemin(g, PETIT, [0], [3], 17 * 60, 1), null);
});

test('petit réseau : le rythme « tranquille » rallonge les pistes', () => {
  const g = petitReseau();
  const r = plusCourtChemin(g, { ...PETIT, reglages: { ...REGLAGES, pace: 0.65 } }, [0], [3], 600, 2);
  assert.equal(Math.round(r.t), Math.round(1000 / ((20 * 0.65) / 3.6)));
});

/* ---------- Le vrai réseau du domaine ---------- */
test('réseau : réparations et jonctions du plan officiel appliquées', () => {
  assert.ok(G.stitched > 0);
  assert.equal(G.joins, PLAN_JONCTIONS.length, 'une jonction du plan officiel n’a pas trouvé sa cible');
});

test('depuis le haut de chaque remontée, on peut rentrer dans chaque village (niveau noir, départ 9 h)', () => {
  const out = [];
  for (const [v] of VILLAGES)
    D.lifts.forEach((l, i) => {
      if (l.hide || l.t === 'Tapis' || !G.lift[i]) return;
      if (!chemin([G.lift[i][1]], village(v), 540, 3)) out.push(`${l.n} → ${v}`);
    });
  assert.deepEqual(out, []);
});

test('retourPossible : chaque haut de remontée peut rentrer au niveau noir, comme le calcul complet', () => {
  const ok = retourPossible(G, donnees(), 3, village('valdaille'));
  const out = [];
  D.lifts.forEach((l, i) => {
    if (l.hide || l.t === 'Tapis' || !G.lift[i]) return;
    if (!ok[G.lift[i][1]]) out.push(l.n);
  });
  assert.deepEqual(out, []);
});

test('un niveau plus élevé ne rallonge jamais le trajet', () => {
  const out = [];
  D.lifts.forEach((l, i) => {
    if (l.hide || !G.lift[i]) return;
    const r = [1, 2, 3].map(lvl => chemin([G.lift[i][1]], village('lac'), 540, lvl));
    for (let k = 0; k < 2; k++) if (r[k] && (!r[k + 1] || r[k + 1].t > r[k].t + 1e-6)) out.push(`${l.n} ${k + 1}`);
  });
  assert.deepEqual(out, []);
});

test('trajet au niveau rouge : aucune piste noire empruntée', () => {
  const R = chemin(village('val'), village('lac'), 540, 2);
  assert.ok(R.t > 20 * 60 && R.t < 3 * 3600, `durée ${R.t} s`);
  const tropDures = R.path.filter(j => (G.ty[j] === 0 || G.ty[j] === 5) && rangPiste(D.pistes[G.rf[j]]) > 2);
  assert.equal(tropDures.length, 0);
});

test('remontées fermées : aucune montée après l’heure de fermeture', () => {
  const R = chemin(village('val'), village('lac'), 16 * 60 + 46, 3);
  assert.equal(R ? R.path.filter(j => G.ty[j] === 1).length : 0, 0);
});

test('« sans navette ni train » : aucune navette ni train dans le trajet', () => {
  const R = chemin(village('val'), village('1800'), 540, 3, { nobus: true });
  assert.ok(R);
  assert.equal(R.path.filter(j => G.ty[j] === 4 || G.ty[j] === 6).length, 0);
});

test('liaisons Tignes ↔ Val d’Isère : horaires du train violet dans le bon sens', () => {
  assert.deepEqual(TRAIN_VIOLET[0], [495, 525, 660, 870, 995, 1055, 1110], 'Tignes 1800 vers Val d’Isère');
  assert.deepEqual(TRAIN_VIOLET[1], [485, 515, 650, 860, 985, 1045, 1100], 'Val d’Isère vers Tignes 1800');

  const e = [0, 1, 6, 0, 0];
  const g = compacterReseau({ n: [0, 0, 1, 0], z: [1800, 1800], e, stitched: 0, joins: 0 });
  const r = plusCourtChemin(g, PETIT, [0], [1], 526, 3);
  assert.ok(r, 'un départ du train violet existe après 8 h 46');
  assert.equal(r.path.length, 1);
  assert.equal(g.ty[r.path[0]], 6);
});

/* ---------- Ski de fond et piétons (document d'accès de Tignes) ---------- */
test('accès des remontées : chaque nom du document de Tignes correspond à une remontée de data.json', () => {
  const noms = new Set(D.lifts.map(l => cle(l.n)));
  assert.deepEqual(
    Object.keys(ACCES_REMONTEES).filter(k => !noms.has(k)),
    []
  );
});

// remontées empruntées par un trajet, et pistes (il ne doit y en avoir aucune hors du mode ski)
const remonteesDe = R => R.path.filter(j => G.ty[j] === 1 || G.ty[j] === 3).map(j => D.lifts[G.rf[j]]);
const pistesDe = R => R.path.filter(j => G.ty[j] === 0 || G.ty[j] === 5);
const sommet = nom => G.lift[D.lifts.findIndex(l => l.n === nom)][1];

test('à pied : Tignes Le Lac → sommet de la Tovière et retour, sans piste, remontées permises aux piétons', () => {
  const aller = chemin(village('lac'), [sommet('Tovière')], 540, 3, { mode: 'pieton' });
  const retour = chemin([sommet('Tovière')], village('lac'), 600, 3, { mode: 'pieton' });
  for (const R of [aller, retour]) {
    assert.ok(R);
    assert.equal(pistesDe(R).length, 0);
    assert.ok(remonteesDe(R).every(l => l.acc && l.acc.pieton));
  }
});

test('à pied : un télésiège permis aux piétons se redescend (Bollin) ; un interdit ne sert jamais (Merles)', () => {
  const R = chemin([sommet('TSD6 Bollin')], village('claret'), 600, 3, { mode: 'pieton' });
  assert.ok(R);
  assert.equal(pistesDe(R).length, 0);
  assert.equal(chemin(village('claret'), [sommet('Merles')], 540, 3, { mode: 'pieton' }), null);
});

test('en ski de fond : seulement les remontées permises au ski de fond (Brévières, oui ; Tovière, non)', () => {
  const R = chemin(village('brev'), [sommet('TCD8 des Brévières')], 540, 3, { mode: 'fond' });
  assert.ok(R);
  assert.ok(remonteesDe(R).every(l => l.acc && l.acc.fond));
  assert.equal(chemin(village('lac'), [sommet('Tovière')], 540, 3, { mode: 'fond', nobus: true }), null);
});

test('à skis : les redescentes ajoutées pour les piétons ne servent jamais', () => {
  const out = [];
  D.lifts.forEach((l, i) => {
    if (!l.descP || !G.lift[i]) return;
    const R = chemin([G.lift[i][1]], village('claret'), 540, 1);
    if (R && R.path.some(j => G.ty[j] === 3 && D.lifts[G.rf[j]].descP)) out.push(l.n);
  });
  assert.deepEqual(out, []);
  assert.ok(
    D.lifts.some(l => l.descP),
    'aucune redescente piétonne ajoutée'
  );
});

test('à pied côté Val d’Isère : Solaise et Olympique ; Céma en montée seulement ; Bellevarde Express jamais', () => {
  const R = chemin(village('val'), [sommet('Solaise')], 540, 3, { mode: 'pieton' });
  assert.ok(R);
  assert.equal(pistesDe(R).length, 0);
  assert.ok(chemin(village('val'), [sommet('Olympique')], 540, 3, { mode: 'pieton' }));
  assert.equal(chemin(village('val'), [sommet('Bellevarde Express')], 540, 3, { mode: 'pieton' }), null);
  // tour de l'Iseran : sentier du haut du Vallon au pied de Cascade, retour par Céma (jamais en descente)
  const tour = chemin([sommet('Cascade')], village('fornet'), 600, 3, { mode: 'pieton' });
  assert.ok(tour);
  assert.ok(!tour.path.some(j => G.ty[j] === 3 && D.lifts[G.rf[j]].n === 'Céma'));
  assert.ok(
    chemin([sommet("Vallon de l'Iseran")], [sommet('Cascade')], 600, 3, { mode: 'pieton' }).path.some(
      j => G.ty[j] === 7
    )
  );
});

test('à skis : les sentiers piétons (type 7) ne servent jamais', () => {
  const R = chemin([sommet("Vallon de l'Iseran")], village('fornet'), 540, 3);
  assert.ok(R);
  assert.ok(!R.path.some(j => G.ty[j] === 7));
  assert.equal(G.ty.filter(t => t === 7).length, 2, 'un sentier piéton n’a pas trouvé ses gares');
});

test('retourPossible à pied : on rentre du sommet de la Tovière, pas de celui des Merles', () => {
  const ok = retourPossible(G, donnees({ mode: 'pieton' }), 3, village('lac'));
  assert.equal(ok[sommet('Tovière')], 1);
  assert.equal(ok[sommet('Merles')], 0);
});

test('Dijkstra : la durée trouvée est bien la plus courte (comparaison avec un calcul naïf)', () => {
  // calcul naïf : relaxation de toutes les arêtes jusqu'à stabilité, avec le même coût, depuis l'arbre complet
  const src = village('lac'),
    dist = chemin(src, [], 540, 3, {}, { full: true });
  let maxEcart = 0;
  for (let u = 0; u < G.N; u++)
    for (let j = G.off[u]; j < G.off[u + 1]; j++) {
      const v = G.to[j];
      if (!isFinite(dist[u]) || !isFinite(dist[v])) continue;
      // en passant par u, on ne peut pas arriver en v plus tôt que la durée trouvée pour v
      const R = chemin([u], [v], 540 + dist[u] / 60, 3);
      if (R) maxEcart = Math.max(maxEcart, dist[v] - (dist[u] + R.t));
    }
  assert.ok(maxEcart < 1e-6, `écart ${maxEcart} s`);
});

test('point le plus proche : la grille donne le même résultat qu’un parcours complet', () => {
  const brute = (x, y) => {
    const c = [];
    for (let i = 0; i < G.N; i++) c.push([(G.X[2 * i] - x) ** 2 + (G.X[2 * i + 1] - y) ** 2, i]);
    c.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const lim = Math.max(c[0][0] * 4, 900);
    return {
      n: c[0][1],
      k: c
        .filter(v => v[0] <= lim)
        .slice(0, 10)
        .map(v => v[1])
    };
  };
  let graine = 1;
  const hasard = () => (graine = (graine * 16807) % 2147483647) / 2147483647;
  const out = [];
  for (let t = 0; t < 500; t++) {
    // points sur la carte, mais aussi en dehors (position GPS loin du domaine)
    const x = -500 + hasard() * 2600,
      y = -500 + hasard() * 2400;
    const b = brute(x, y);
    if (noeudProche(G, x, y) !== b.n || noeudsProches(G, x, y).join() !== b.k.join()) out.push([x, y]);
  }
  assert.deepEqual(out, []);
});

test('plan schématique : l’est à droite, l’altitude et le sud vers le haut', () => {
  const [x0, y0] = projeterSchema(500, 800, 2000);
  assert.ok(projeterSchema(600, 800, 2000)[0] > x0, 'plus à l’est = plus à droite');
  assert.ok(projeterSchema(500, 800, 2500)[1] < y0, 'plus haut = plus haut à l’écran');
  assert.ok(projeterSchema(500, 900, 2000)[1] < y0, 'plus au sud = plus haut à l’écran');
});

test('plan schématique : un tracé simplifié garde ses bouts et ses virages, et le chemin lissé passe par eux', () => {
  const droite = Array.from({ length: 50 }, (_, i) => [i, 0.01 * (i % 2)]);
  assert.deepEqual(simplifier(droite, 0.5), [droite[0], droite[49]]);
  const coude = [
    [0, 0],
    [5, 0.1],
    [10, 0],
    [10, 5],
    [10, 10]
  ];
  assert.deepEqual(simplifier(coude, 0.5), [
    [0, 0],
    [10, 0],
    [10, 10]
  ]);
  const d = cheminLisse([
    [0, 0],
    [10, 0],
    [10, 10]
  ]);
  assert.match(d, /^M0 0C.* 10 0C.* 10 10$/);
});

test('plan schématique : les étiquettes gardées ne se chevauchent pas, la plus prioritaire d’abord', () => {
  const et = [
    { x: 0, y: 0, l: 40, h: 16, pr: 1 },
    { x: 10, y: 0, l: 40, h: 16, pr: 5 },
    { x: 100, y: 0, l: 40, h: 16, pr: 0 }
  ];
  assert.deepEqual(etiquettesVisibles(et, 1), [false, true, true]);
  // en zoomant (plus de pixels par unité), les deux premières s'écartent et tiennent toutes
  assert.deepEqual(etiquettesVisibles(et, 8), [true, true, true]);
});

test('GPS : une position hors limites ou trop ancienne est rejetée', () => {
  const now = Date.now();
  assert.equal(validerPositionGps({ latitude: 91, longitude: 6.9, timestamp: now }, now), null);
  assert.equal(validerPositionGps({ latitude: 45.5, longitude: 6.9, timestamp: now - 11 * 60 * 1000 }, now), null);
  const p = validerPositionGps({ latitude: 45.5, longitude: 6.9, accuracy: 20, timestamp: now }, now);
  assert.equal(qualifierPositionGps(p, now).niveau, 'bonne');
  assert.equal(
    qualifierPositionGps(
      validerPositionGps({ latitude: 45.5, longitude: 6.9, accuracy: 700, timestamp: now }, now),
      now
    ).niveau,
    'mauvaise'
  );
});

const LIMITES = { ski: 947, free: false, skiT: 1800, bus: 1010, skiVent: null };
test('pastille de retour : heure limite, urgence, train violet, puis plus rien', () => {
  const p = (now, d = {}) => pastilleRetour({ ...LIMITES, ...d }, now);
  assert.deepEqual(p(900), { texte: 'Retour : partir avant 15:47 · 47 min', classe: '', reste: 47, limite: 'ski' });
  assert.equal(p(920).classe, 'warn');
  assert.equal(p(935).classe, 'late');
  assert.match(p(947).texte, /partez maintenant/);
  assert.equal(p(948).limite, 'bus');
  assert.equal(p(1011).reste, null);
  assert.equal(p(900, { free: true }).reste, null);
});

test('pastille de retour : l’heure limite « vent » passée, l’alerte reste rouge', () => {
  const p = (now, skiVent = 782) => pastilleRetour({ ...LIMITES, skiVent }, now);
  assert.equal(p(720).classe, 'warn');
  assert.equal(p(780).classe, 'late');
  for (const r of [p(783), p(860), p(700, -1)]) {
    assert.equal(r.classe, 'late');
    assert.match(r.texte, /💨.*dès que possible.*dernière heure 15:47/);
    assert.equal(r.limite, 'ski');
  }
  assert.equal(p(950).limite, 'bus', 'les deux heures passées : train violet');
});

test('pastille de retour : une position ancienne est signalée', () => {
  assert.doesNotMatch(pastilleRetour(LIMITES, 900, 1).texte, /position/);
  assert.match(
    pastilleRetour(LIMITES, 900, 38).texte,
    /partir avant 15:47 · 47 min · GPS faible, position d'il y a 38 min$/
  );
});

test('départ : pas de nœud de départ plus haut que soi (retour « sans remontée » trop optimiste)', () => {
  const n = 3244,
    [x, y] = [G.X[2 * n], G.X[2 * n + 1]],
    libre = src => !!chemin(src, village('valdaille'), 1155, 2, {}, { noTrain: true });
  assert.equal(libre([n]), false, 'après la fermeture, plus de retour depuis ce point exact');
  assert.equal(libre(noeudsDepart(G, x, y)), false);
  for (let i = 0; i < G.N; i += 37) {
    const c = noeudsDepart(G, G.X[2 * i], G.X[2 * i + 1]);
    assert.ok(c.length && c.every(k => G.Z[k] <= G.Z[c[0]] + 5));
  }
});

test('départ à pied dans un village : jamais bloqué sur un bout de réseau isolé (tapis « Snowtubing »)', () => {
  // tous les 50 m, à 300 m autour du centre : assez de nœuds atteignables, à 10 h 30, noires permises (certaines pentes voisines n'ont
  // que cela)
  for (const [nom, lon, lat] of [
    ['Val Claret', 6.9007, 45.4577],
    ['Le Lac', 6.9063, 45.4683],
    ['Le Lavachet', 6.9075, 45.4745],
    ['Tignes 1800', 6.9265, 45.4925],
    ['Les Brévières', 6.9235, 45.5075],
    ['La Daille', 6.9655, 45.4585],
    ['Val d’Isère', 6.98, 45.4483]
  ]) {
    const [cx, cy] = projeter(lon, lat);
    for (let i = -6; i <= 6; i++)
      for (let j = -6; j <= 6; j++) {
        const temps = chemin(noeudsDepart(G, cx + i * 5, cy + j * 5), [], 630, 3, {}, { full: true });
        const n = [...temps].filter(Number.isFinite).length;
        assert.ok(n > 1000, `${nom}, ${i * 50} m et ${j * 50} m : ${n} nœuds atteignables`);
      }
  }
});

test('retour impossible à ce niveau : le message dit quoi faire', () => {
  assert.match(texteSansRetour(3), /noire.*pisteurs/);
  assert.match(texteSansRetour(4), /Pas de retour trouvé.*taxi/);
});

test('fermetures de printemps : le décalage repousse les heures relevées, pas l’heure publiée du jour', async () => {
  const { heureFermeture } = await import('../js/logique/itineraire.js');
  const motte = { id: 'l:grande motte', n: 'Grande Motte' },
    ST = { link: '17:30', close: '17:30' };
  assert.equal(heureFermeture(motte, ST), 15 * 60 + 30);
  assert.equal(heureFermeture(motte, { ...ST, tard: 45 }), 16 * 60 + 15);
  assert.equal(heureFermeture(motte, { ...ST, tard: 45 }, 15 * 60), 15 * 60);
  // le réglage de fermeture reste le maximum
  assert.equal(heureFermeture(motte, { link: '16:00', close: '16:00', tard: 60 }), 16 * 60);
});

test('recherche : mots dans le désordre, genre, pluriel, petits mots ; fautes seulement si demandé', () => {
  const m = (texte, nom, genre, tolerant) => preparerRecherche(texte, tolerant)(nom, genre);
  assert.ok(m('', 'Sache'));
  assert.ok(m('val pharmacies', 'Pharmacie du Val Claret'));
  assert.ok(m('pistes noires', 'Sache', 'piste Noire'));
  assert.ok(m('télésiège de Fresse', 'Fresse', 'Télésiège'));
  assert.ok(m('val d’isère', "Snowpark de Val d'Isère"));
  assert.ok(!m('bar', 'Fornet', 'Zone embarquement')); // le genre se lit depuis le début des mots
  assert.ok(!m('noire', 'Sache', 'piste Rouge'));
  assert.ok(!m('d', 'Sache'));
  assert.equal(ecart('tomeuse', 'tommeuse'), 1);
  for (const [faute, nom] of [
    ['tomeuse', 'Tommeuses'],
    ['grande mote', 'Grande Motte'],
    ['olimpique', 'Olympique'],
    ['belvarde', 'Face de Bellevarde']
  ]) {
    assert.ok(!m(faute, nom), faute);
    assert.ok(m(faute, nom, '', true), faute);
  }
  assert.ok(!m('zzzz', 'Sache', '', true));
});

test('boussole : cap du haut de l’écran, téléphone droit ou couché', () => {
  assert.equal(capEcran({ webkitCompassHeading: 350 }, 0), 350, 'iPhone droit');
  assert.equal(capEcran({ webkitCompassHeading: 350 }, 90), 80, 'iPhone couché');
  assert.equal(capEcran({ absolute: true, alpha: 90 }, 0), 270, 'Android droit');
  assert.equal(capEcran({ absolute: true, alpha: 90 }, 270), 180, 'Android couché');
  assert.equal(capEcran({ absolute: false, alpha: 90 }, 0), null, 'nord inconnu');
  assert.equal(capEcran({ webkitCompassHeading: -1 }, 0), null, 'capteur pas prêt');
});

test('boussole du panorama 3D : cap et hauteur du regard, téléphone tenu debout', () => {
  const rond = r => r && [Math.round(r.cap) % 360, Math.round(r.hauteur) + 0];
  assert.deepEqual(rond(regard({ absolute: true, alpha: 270, beta: 90, gamma: 0 }, 0)), [90, 0], 'est, horizon');
  assert.deepEqual(rond(regard({ absolute: true, alpha: 270, beta: 110, gamma: 0 }, 0)), [90, 20], 'est, vers le haut');
  // couché, haut du téléphone à gauche : le haut pointe vers le nord, on regarde vers l'est
  assert.deepEqual(rond(regard({ absolute: true, alpha: 0, beta: 0, gamma: -90 }, 90)), [90, 0]);
  assert.deepEqual(
    rond(regard({ webkitCompassHeading: 0, alpha: 0, beta: 0, gamma: -90 }, 90)),
    [90, 0],
    'iPhone couché'
  );
  assert.equal(regard({ absolute: false, alpha: 10, beta: 90, gamma: 0 }, 0), null);
});
