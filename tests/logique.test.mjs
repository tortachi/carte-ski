// Tests unitaires du calcul de trajet (js/logique/), directement dans Node, sans navigateur : quelques
// millisecondes chacun, au lieu de démarrer Chromium. Les modules de js/logique/ ne dépendent que de leurs
// paramètres : on leur passe les données de data.json et graph.json, et des réglages choisis pour chaque test.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readJSON } from './aide.mjs';
import { corrigerAvecPlan, PLAN_JONCTIONS, VILLAGES } from '../js/base/plan-officiel.js';
import { rangPiste } from '../js/base/constantes.js';
import { compacterReseau, noeudProche, noeudsProches, noeudsVillage, reparerReseau } from '../js/logique/reseau.js';
import {
  fermetureRemontee,
  horairesPieton,
  horairesRemontee,
  plusCourtChemin,
  retourPossible
} from '../js/logique/itineraire.js';
import { appliquerEtatDirect, heureEtatDirect } from '../js/logique/etat-direct.js';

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

test('heure de fermeture de chaque remontée : celle du bulletin, plafonnée par les réglages', () => {
  const l = n => D.lifts.find(x => x.n === n);
  assert.equal(fermetureRemontee(l('Grande Motte'), REGLAGES), 15 * 60 + 30); // bulletin : 15 h 30
  assert.equal(fermetureRemontee(l('Grande Motte'), { ...REGLAGES, close: '15:00' }), 15 * 60);
  assert.equal(fermetureRemontee(l('Tovière'), REGLAGES), 16 * 60 + 15); // liaison : réglage 16 h 15 avant 16 h 30
  assert.equal(fermetureRemontee(l('Datcha'), REGLAGES), 16 * 60 + 45); // absente du bulletin : réglage
  assert.equal(fermetureRemontee(l('Rogoney'), REGLAGES), 16 * 60 + 45); // 17 h 10 au bulletin, plafonnée
});

test('remontée qui ferme tôt : plus de montée après son heure, même avant l’heure des réglages', () => {
  const i = D.lifts.findIndex(x => x.n === 'Grande Motte');
  const [bas, haut] = G.lift[i];
  const monte = dep => {
    const R = chemin([bas], [haut], dep, 4);
    return !!R && R.path.some(j => G.ty[j] === 1 && G.rf[j] === i);
  };
  assert.ok(monte(15 * 60), 'ouverte à 15 h');
  assert.ok(!monte(15 * 60 + 35), 'fermée à 15 h 35 (bulletin : 15 h 30), alors que les réglages disent 16 h 45');
});

test('heure d’ouverture de chaque remontée : attente jusqu’à l’ouverture de la Grande Motte (9 h 30)', () => {
  const l = n => D.lifts.find(x => x.n === n);
  assert.deepEqual(horairesRemontee(l('Grande Motte'), REGLAGES), { ouverture: 9 * 60 + 30, fermeture: 15 * 60 + 30 });
  // heures du jour (état en direct) avant celles de la saison, fermeture toujours plafonnée par les réglages
  assert.deepEqual(horairesRemontee({ ...l('Grande Motte'), hd: ['10:00', '17:30'] }, REGLAGES), {
    ouverture: 600,
    fermeture: 16 * 60 + 45
  });
  const i = D.lifts.findIndex(x => x.n === 'Grande Motte');
  const [bas, haut] = G.lift[i];
  const R = chemin([bas], [haut], 9 * 60, 4);
  assert.ok(R && R.t >= 30 * 60, `arrivée en haut après 9 h 30 (trajet de ${Math.round(R?.t / 60)} min depuis 9 h)`);
});

test('durées réelles des remontées : la Grande Motte monte en 2 min 50', () => {
  const l = D.lifts.find(x => x.n === 'Grande Motte');
  assert.equal(Math.round(l.L / l.v), 170);
});

test('état du jour : remontée et piste fermées évitées, état d’un autre jour ignoré', () => {
  const i = D.lifts.findIndex(x => x.n === 'Grande Motte');
  const [bas, haut] = G.lift[i];
  const monte = opt => {
    const R = chemin([bas], [haut], 10 * 60, 4, {}, opt);
    return !!R && R.path.some(j => G.ty[j] === 1 && G.rf[j] === i);
  };
  const henri = D.pistes.find(p => p.n === 'Henri');
  const E = {
    v: 1,
    lu: '2026-12-17T08:00:00Z',
    maj: { tignes: '2026-12-17 08:45', 'val-d-isere': '2026-12-16 17:00' },
    r: {
      'grande motte': ['f', '09:30', '15:30', 'tignes'],
      toviere: ['o', '08:45', '16:30', 'tignes'],
      solaise: ['f', '09:00', '16:30', 'val-d-isere']
    },
    p: { [henri.id]: ['f', 0, 'tignes'], 'p:autre': ['o', 1, 'tignes'] }
  };
  try {
    const bilan = appliquerEtatDirect(E, D.pistes, D.lifts, '2026-12-17');
    assert.deepEqual(bilan.stations, ['tignes']);
    const l = n => D.lifts.find(x => x.n === n);
    assert.equal(l('Grande Motte').ferme, true);
    assert.equal(l('Tovière').ferme, false);
    assert.equal(horairesRemontee(l('Tovière'), REGLAGES).ouverture, 8 * 60 + 45);
    assert.equal(l('Solaise').etat, undefined, 'bulletin de Val d’Isère de la veille : ignoré');
    assert.equal(henri.ferme, true);
    assert.ok(!monte(), 'Grande Motte fermée : pas de montée');
    assert.ok(monte({ sansEtat: true }), 'sans l’état du jour : montée possible');
    assert.equal(heureEtatDirect(E, '2026-12-17'), '08:45');
    // pistes : rien tant qu'aucune n'est ouverte dans la station (le bulletin du matin les dit toutes fermées)
    appliquerEtatDirect({ ...E, p: { [henri.id]: ['f', 0, 'tignes'] } }, D.pistes, D.lifts, '2026-12-17');
    assert.equal(henri.ferme, undefined);
    // le lendemain, plus rien ne compte
    appliquerEtatDirect(E, D.pistes, D.lifts, '2026-12-18');
    assert.equal(l('Grande Motte').ferme, undefined);
    assert.ok(monte());
  } finally {
    appliquerEtatDirect(null, D.pistes, D.lifts, '');
  }
});

test('à pied : remontées ouvertes aux piétons seulement, à leurs heures, montée et descente', () => {
  const l = n => D.lifts.find(x => x.n === n);
  const i = n => D.lifts.indexOf(l(n));
  const pied = (src, dst, dep, jour = '2026-12-17') => chemin(src, dst, dep, 3, {}, { pieton: true, jour });
  const remontees = R => R.path.filter(j => [1, 3, 7].includes(G.ty[j])).map(j => D.lifts[G.rf[j]].n);
  // décembre : Grande Motte, dernière montée piétons 15 h (15 h 30 pour les skieurs) ; en mars 15 h 30
  assert.deepEqual(horairesPieton(l('Grande Motte'), REGLAGES, '2026-12-17'), {
    descente: true,
    gratuite: false,
    premiere: 570,
    derniereMontee: 900,
    derniereDescente: 930
  });
  assert.equal(horairesPieton(l('Grande Motte'), REGLAGES, '2027-03-22').derniereMontee, 930);
  assert.equal(horairesPieton(l('TSD6 Tichot'), REGLAGES, '2026-12-17').descente, true);
  assert.equal(horairesPieton(l('Céma'), REGLAGES, '2026-12-17').descente, false);
  assert.equal(horairesPieton(l('TCD8 des Brévières'), REGLAGES, '2026-12-17').gratuite, true);
  assert.equal(horairesPieton(l('TKD1 Col du Palet'), REGLAGES, '2026-12-17'), null);
  // Val Claret → haut de la Grande Motte par le funiculaire puis le téléphérique, sans piste
  const R = pied(village('claret'), [G.lift[i('Grande Motte')][1]], 600);
  assert.ok(R, 'trajet à pied vers le haut de la Grande Motte');
  assert.ok(
    R.path.every(j => G.ty[j] !== 0 && G.ty[j] !== 5),
    'aucune piste'
  );
  assert.deepEqual(remontees(R), ['Perce-Neige', 'Grande Motte']);
  assert.equal(pied(village('claret'), [G.lift[i('Grande Motte')][1]], 14 * 60 + 50), null, 'trop tard en décembre');
  // redescente à pied : haut des Chaudannes → Le Lavachet, par le télésiège (descente réservée aux piétons)
  const D2 = pied([G.lift[i('TSD6 Chaudannes')][1]], village('lavachet'), 600);
  assert.ok(D2 && D2.path.some(j => G.ty[j] === 7 && G.rf[j] === i('TSD6 Chaudannes')), 'descente du télésiège');
  // remontée fermée aux piétons : le haut du Col du Palet n'est pas accessible à pied
  assert.equal(pied(village('claret'), [G.lift[i('TKD1 Col du Palet')][1]], 600), null);
  // un skieur ne prend jamais la descente réservée aux piétons
  const S = chemin([G.lift[i('TSD6 Chaudannes')][1]], village('lavachet'), 600, 3);
  assert.ok(S && S.path.every(j => G.ty[j] !== 7));
});

test('plan officiel 2026-27 : pistes nommées et places des remontées', () => {
  const noms = n => D.pistes.filter(p => p.n === n).map(p => p.id);
  assert.deepEqual(noms('Balmes'), ['u:6', 'u:137', 'u:158', 'u:252']);
  assert.deepEqual(noms('Buis'), ['u:195']);
  assert.ok(noms('Bergerie').length === 2 && noms('Lac Ouillette').length === 5 && noms('Dépôt').length === 1);
  assert.equal(D.lifts.find(l => l.n === 'Funival').o, '272');
  assert.equal(D.lifts.find(l => l.n === 'Glacier').o, '6');
});

test('plan officiel 2026-27 : couleurs corrigées', () => {
  const p = n => D.pistes.filter(x => x.n === n);
  assert.deepEqual(
    p('Rosset').map(x => x.c),
    ['b']
  );
  assert.deepEqual(
    p('Traversée du Rogoney').map(x => x.c),
    ['b']
  );
  assert.deepEqual(
    p('Pitots').map(x => x.c),
    ['v']
  );
  assert.deepEqual(
    p('Myrtilles').map(x => x.c),
    ['v']
  ); // « Route des Ruines » dans OSM
  assert.equal(p('Route des Ruines').length, 0);
  // deux pistes « Signal » : bleue à Tignes (Palet), noire à Val d'Isère (sous le téléski du Signal)
  assert.deepEqual(
    p('Signal')
      .map(x => x.c)
      .sort(),
    ['b', 'n']
  );
  for (const n of ['Asters', 'Epilobes', 'Œillet'])
    assert.ok(
      p(n).every(x => x.c === 'f' && x.nat),
      n
    );
});

test('« sans navette ni train » : aucune navette ni train dans le trajet', () => {
  const R = chemin(village('val'), village('1800'), 540, 3, { nobus: true });
  assert.ok(R);
  assert.equal(R.path.filter(j => G.ty[j] === 4 || G.ty[j] === 6).length, 0);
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
