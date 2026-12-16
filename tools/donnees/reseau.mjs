/*
 * Génère graph.json (réseau du calcul de trajet) à partir de data.json, du relief et de corrections.json.
 *
 *   node tools/donnees/reseau.mjs [--data data.json] [--sortie tools/donnees/sortie/graph.json] [--ecrire]
 *
 * Sans --ecrire, le résultat va dans tools/donnees/sortie/ ; --ecrire remplace graph.json à la racine.
 * Format : { n: [x0,y0,x1,y1…], z: [altitudes], e: [de, vers, type, réf, longueur…] } (voir js/06-trajet.js).
 *
 * Règles (retrouvées sur le graph.json d'origine, qu'elles reproduisent à l'identique, à une altitude d'1 m près) :
 *  1. Nœuds de piste : chaque tronçon de piste (data.pistes[i].s) est recoupé tous les 40 m environ
 *     (entre deux sommets : max(1, ⌊longueur/4⌋) morceaux), coordonnées arrondies au dixième ;
 *     altitude = relief interpolé au point exact (avant arrondi des coordonnées), arrondie au mètre.
 *  2. Type 0 (descente) entre nœuds successifs, réf = indice de la piste, longueur = distance en mètres.
 *  3. Type 5 (remonter la piste à pied ou en poussant) : arête inverse quand le morceau descend de 4 m au plus.
 *  4. Type 2 (à pied) entre pistes différentes : nœuds à 45 m au plus, sans monter de plus de 10 m.
 *  5. Remontées : nœud du bas puis nœud du haut (premier et dernier point du tracé), altitudes du relief ;
 *     type 1 bas → haut (longueur = L), type 3 haut → bas pour les cabines (corrections.descenteEnCabine).
 *  6. Type 2 piste → bas d'une remontée : 110 m au plus, sans monter de plus de 25 m.
 *     Type 2 haut d'une remontée → piste : 200 m au plus.
 *  7. Type 2 entre bas de remontées (dans les deux sens) et du haut d'une remontée au bas d'une autre : 120 m au plus.
 *  8. Navettes (type 4, réf = minutes) et train (type 6, réf = sens) : corrections.json.
 *  9. Culs-de-sac : les liaisons de réparation du réseau d'origine (reparations.json, règle non retrouvée) sont
 *     reprises tant que les pistes concernées n'ont pas changé. Ensuite, un nœud de piste d'où l'on ne peut encore
 *     rejoindre aucune remontée, sur une piste nouvelle ou modifiée depuis (empreintes dans reparations.json),
 *     est relié au nœud le plus proche (400 m au plus) qui le permet ;
 *     longueur = distance + 8 × montée, comme dans l'original.
 * Les jonctions du plan officiel et les petites coutures (stitch) restent appliquées au chargement par l'appli.
 */
import { createHash } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { ICI, RACINE, altitude, ecrireJSON, key, lireJSON, options, r1 } from './commun.mjs';

export function construireReseau(data, corr, rep = { liaisons: [] }) {
  const X = [],
    Z = [],
    E = [];
  const ajoute = (x, y, z) => {
    X.push(x, y);
    Z.push(z);
    return Z.length - 1;
  };
  const dist = (a, b) => Math.hypot(X[2 * a] - X[2 * b], X[2 * a + 1] - X[2 * b + 1]);
  const m = d => Math.round(d * 10);
  const piste = []; // indice de piste de chaque nœud de piste
  const finTroncon = new Set();
  const ref = new Map(); // « id|tronçon|rang » -> nœud (pour reparations.json)

  // 1-3. Pistes
  data.pistes.forEach((p, pi) => {
    p.s.forEach((s, si) => {
      let rang = 0;
      let u = ajoute(s[0], s[1], Math.round(altitude(s[0], s[1])));
      piste[u] = pi;
      ref.set(`${p.id}|${si}|${rang++}`, u);
      for (let i = 2; i < s.length; i += 2) {
        const [x0, y0, x1, y1] = [s[i - 2], s[i - 1], s[i], s[i + 1]];
        const n = Math.max(1, Math.floor(Math.hypot(x1 - x0, y1 - y0) / 4));
        for (let j = 1; j <= n; j++) {
          // altitude prise au point exact, avant l'arrondi des coordonnées
          const x = x0 + ((x1 - x0) * j) / n,
            y = y0 + ((y1 - y0) * j) / n;
          const v = ajoute(r1(x), r1(y), Math.round(altitude(x, y)));
          piste[v] = pi;
          ref.set(`${p.id}|${si}|${rang++}`, v);
          const ln = m(dist(u, v));
          E.push(u, v, 0, pi, ln);
          if (Z[u] - Z[v] <= 4) E.push(v, u, 5, pi, ln);
          u = v;
        }
      }
      finTroncon.add(u);
    });
  });
  const P0 = Z.length;

  // 4. Passages à pied entre pistes (grille de 4,5 unités pour ne comparer que les voisins)
  const grille = new Map(),
    cle = (x, y) => Math.floor(x / 4.5) + ',' + Math.floor(y / 4.5);
  for (let u = 0; u < P0; u++) {
    const k = cle(X[2 * u], X[2 * u + 1]);
    if (!grille.has(k)) grille.set(k, []);
    grille.get(k).push(u);
  }
  const voisins = (x, y, r) => {
    const out = [],
      c = Math.ceil(r / 4.5),
      cx = Math.floor(x / 4.5),
      cy = Math.floor(y / 4.5);
    for (let dx = -c; dx <= c; dx++)
      for (let dy = -c; dy <= c; dy++) for (const v of grille.get(cx + dx + ',' + (cy + dy)) || []) out.push(v);
    return out.sort((a, b) => a - b);
  };
  const EPS = 1e-9;
  for (let a = 0; a < P0; a++)
    for (const b of voisins(X[2 * a], X[2 * a + 1], 4.5)) {
      if (piste[a] === piste[b]) continue;
      const d = dist(a, b);
      if (d <= 4.5 + EPS && Z[b] - Z[a] <= 10) E.push(a, b, 2, -1, m(d));
    }

  // 5. Remontées
  const typeCabine = new Set(corr.descenteEnCabine);
  const bas = [],
    haut = [];
  data.lifts.forEach((l, i) => {
    bas[i] = ajoute(l.s[0], l.s[1], Math.round(altitude(l.s[0], l.s[1])));
    haut[i] = ajoute(l.s.at(-2), l.s.at(-1), Math.round(altitude(l.s.at(-2), l.s.at(-1))));
  });
  data.lifts.forEach((l, i) => {
    E.push(bas[i], haut[i], 1, i, l.L);
    if (typeCabine.has(l.t)) E.push(haut[i], bas[i], 3, i, l.L);
  });
  // 6. Liaisons gares ↔ pistes
  data.lifts.forEach((l, i) => {
    for (const a of voisins(X[2 * bas[i]], X[2 * bas[i] + 1], 11)) {
      const d = dist(a, bas[i]);
      if (d <= 11 + EPS && Z[bas[i]] - Z[a] <= 25) E.push(a, bas[i], 2, -1, m(d));
    }
  });
  data.lifts.forEach((l, i) => {
    for (const b of voisins(X[2 * haut[i]], X[2 * haut[i] + 1], 20)) {
      const d = dist(haut[i], b);
      if (d <= 20 + EPS) E.push(haut[i], b, 2, -1, m(d));
    }
  });
  // 7. Entre gares voisines
  data.lifts.forEach((l, i) =>
    data.lifts.forEach((l2, j) => {
      if (i === j) return;
      if (dist(bas[i], bas[j]) <= 12 + EPS) E.push(bas[i], bas[j], 2, -1, m(dist(bas[i], bas[j])));
      if (dist(haut[i], bas[j]) <= 12 + EPS) E.push(haut[i], bas[j], 2, -1, m(dist(haut[i], bas[j])));
    })
  );
  // 8. Navettes et train
  const gare = nom => {
    const i = data.lifts.findIndex(l => key(l.n) === key(nom));
    if (i < 0) throw new Error('corrections.json : remontée inconnue « ' + nom + ' »');
    return bas[i];
  };
  for (const [a, b, min] of corr.navettes.liste) E.push(gare(a), gare(b), 4, min, 0, gare(b), gare(a), 4, min, 0);
  const [t0, t1] = corr.train.gares.map(gare);
  E.push(t0, t1, 6, 0, 0, t1, t0, 6, 1, 0);

  // 9. Culs-de-sac : liaisons d'origine reprises si la piste n'a pas changé, puis règle approchée pour le reste
  const noeud = (id, t, r, x, y) => {
    const u = ref.get(`${id}|${t}|${r}`);
    return u !== undefined && X[2 * u] === x && X[2 * u + 1] === y ? u : -1;
  };
  let reprises = 0,
    ignorees = 0;
  for (const [i1, t1, r1_, x1, y1, i2, t2, r2, x2, y2, ln] of rep.liaisons) {
    const a = noeud(i1, t1, r1_, x1, y1),
      b = noeud(i2, t2, r2, x2, y2);
    if (a < 0 || b < 0) ignorees++;
    else (E.push(a, b, 2, -1, ln), reprises++);
  }
  const empreinte = p => createHash('sha1').update(JSON.stringify(p.s)).digest('hex').slice(0, 10);
  const verifiee = data.pistes.map(p => rep.pistes?.[p.id] === empreinte(p));
  const ajoutees = reparer(
    X,
    Z,
    E,
    P0,
    bas,
    u => finTroncon.has(u) && !verifiee[piste[u]],
    dist,
    u => !verifiee[piste[u]]
  );
  return {
    graph: { n: X, z: Z, e: E },
    stats: { noeuds: Z.length, aretes: E.length / 5, reparations: { reprises, ignorees, ajoutees } }
  };
}

function reparer(X, Z, E, P0, bas, bout, dist, aVerifier) {
  const N = Z.length;
  const atteint = () => {
    const inv = Array.from({ length: N }, () => []);
    for (let i = 0; i < E.length; i += 5) inv[E[i + 1]].push(E[i]);
    const ok = new Uint8Array(N),
      pile = [...bas];
    for (const b of bas) ok[b] = 1;
    while (pile.length) for (const u of inv[pile.pop()]) if (!ok[u]) ((ok[u] = 1), pile.push(u));
    return ok;
  };
  let n = 0;
  // d'abord les bouts de tronçon sans issue, puis ce qui reste coupé
  for (const passe of [bout, aVerifier]) {
    const ok = atteint();
    for (let u = 0; u < P0; u++) {
      if (ok[u] || !passe(u)) continue;
      let b = -1,
        bd = 40;
      for (let v = 0; v < P0; v++) if (ok[v] && dist(u, v) <= bd) ((bd = dist(u, v)), (b = v));
      if (b < 0) continue;
      E.push(u, b, 2, -1, Math.round(bd * 10 + 8 * Math.max(0, Z[b] - Z[u])));
      n++;
    }
  }
  return n;
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  const o = options({
    data: join(RACINE, 'data.json'),
    sortie: join(ICI, 'sortie', 'graph.json'),
    ecrire: false
  });
  const { graph, stats } = construireReseau(
    lireJSON(o.data),
    lireJSON(join(ICI, 'corrections.json')),
    lireJSON(join(ICI, 'reparations.json'))
  );
  const f = o.ecrire ? join(RACINE, 'graph.json') : o.sortie;
  mkdirSync(dirname(f), { recursive: true });
  ecrireJSON(f, graph);
  const r = stats.reparations;
  console.log(
    `graph.json : ${stats.noeuds} nœuds, ${stats.aretes} arêtes ; réparations : ${r.reprises} reprises, ` +
      `${r.ignorees} ignorées, ${r.ajoutees} ajoutées → ${f}`
  );
}
