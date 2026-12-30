// @ts-check
/*
 * Réseau du calcul de trajet, sans affichage ni état global : fonctions « pures », qui ne dépendent que de
 * leurs paramètres (et des constantes fixes de js/base). Elles se testent directement dans Node
 * (tests/logique.test.mjs), sans navigateur.
 *
 * graph.json contient le réseau brut : n = coordonnées [x0,y0,x1,y1…], z = altitudes, e = arêtes à la suite,
 * 5 nombres chacune : départ, arrivée, type, référence, longueur en mètres.
 * reparerReseau ajoute les liaisons manquantes, compacterReseau range les arêtes par nœud de départ :
 * G.N nœuds, G.X coordonnées, G.Z altitudes, G.off = début des arêtes de chaque nœud, G.to = arrivée,
 * G.fr = départ, G.ty = type, G.rf = référence, G.ln = longueur.
 * Types d'arêtes : 0 piste, 1 montée en remontée, 2 passage à pied, 3 descente en remontée,
 * 4 navette (rf = minutes), 5 piste à pied ou en poussant, 6 train violet (rf = sens),
 * 7 sentier piéton (SENTIERS_PIETONS : jamais à skis).
 */
import { cle } from '../base/outils.js';
import { PLAN_JONCTIONS, SENTIERS_PIETONS, VILLAGES } from '../base/plan-officiel.js';
/**
 * Réseau brut, tel que dans graph.json.
 * @typedef {object} ReseauBrut
 * @property {number[]} n coordonnées des nœuds [x0, y0, x1, y1…], en unités de carte (10 m)
 * @property {number[]} z altitude de chaque nœud, en mètres
 * @property {number[]} e arêtes, 5 nombres chacune : départ, arrivée, type, référence, longueur (m)
 * @property {number} [stitched] liaisons ajoutées par reparerReseau
 * @property {number} [joins] jonctions ajoutées d'après le plan officiel
 */
/**
 * Réseau compacté (compacterReseau) : les arêtes du nœud u sont les indices off[u] à off[u + 1] - 1.
 * @typedef {object} Reseau
 * @property {number} N nombre de nœuds
 * @property {number[]} X coordonnées des nœuds [x0, y0, x1, y1…]
 * @property {number[]} Z altitudes des nœuds
 * @property {Int32Array} off début des arêtes de chaque nœud (N + 1 valeurs)
 * @property {Int32Array} to nœud d'arrivée de chaque arête
 * @property {Int32Array} fr nœud de départ de chaque arête
 * @property {Int8Array} ty type de chaque arête (voir en haut du fichier)
 * @property {Int32Array} rf référence : indice de la piste ou de la remontée, minutes de navette, sens du train
 * @property {Float32Array} ln longueur de chaque arête, en mètres
 * @property {[number, number][]} lift [nœud du bas, nœud du haut] de chaque remontée
 * @property {number} [stitched] voir ReseauBrut
 * @property {number} [joins] voir ReseauBrut
 * @property {Grille} [grid] grille de recherche, créée au premier besoin (grilleDe)
 * @property {Grille} [gridRelies] la même, sans les bouts reliés à rien (noeudsRelies)
 * @property {{ cnt: Int32Array, ix: Int32Array }} [rin] arêtes entrantes, créées au premier besoin (retourPossible)
 * @property {Object<string, Uint8Array>} [ret] retours possibles déjà calculés (js/trajet/calcul.js)
 * @property {Record<string, { R: import('./itineraire.js').Trajet, S: import('../trajet/etapes.js').Resume } | null>} [sh] descentes
 *   jusqu'à la maison déjà calculées (js/ski/derniere-descente.js)
 * @property {string} [retSig] ouvertures pour lesquelles ret a été calculé
 * @property {import('../trajet/navettes.js').Navettes} [bg] tracés des navettes, créés au premier besoin
 */
/**
 * @typedef {object} Grille
 * @property {number} x0 coin de la grille
 * @property {number} y0
 * @property {number} nx nombre de cases en largeur
 * @property {number} ny nombre de cases en hauteur
 * @property {number[][]} cells nœuds de chaque case, ligne par ligne
 */
/** @typedef {import('./itineraire.js').Piste} Piste */
/** @typedef {import('./itineraire.js').Remontee} Remontee */

// Côte qu'on remonte à pied sans hésiter (mètres)
const COTE_MONTEE = 5,
  COTE_LONGUEUR = 60;
// Réparation du réseau : dans les tracés OSM, deux bouts de piste peuvent se toucher (moins de 8 m, même altitude à 8 m près)
// sans être reliés ; on ajoute un court passage à pied dans les deux sens pour ne pas couper des secteurs entiers.
/**
 * @param {ReseauBrut} g modifié sur place
 * @param {Piste[]} PI
 * @param {Remontee[]} LI
 * @returns {ReseauBrut} g
 */
export function reparerReseau(g, PI, LI) {
  const N = g.z.length,
    X = g.n,
    Z = g.z,
    E = g.e,
    have = new Set();
  for (let i = 0; i < E.length; i += 5) have.add(E[i] * N + E[i + 1]);
  const cell = new Map(),
    ck = (/** @type {number} */ x, /** @type {number} */ y) => Math.floor(x) + ',' + Math.floor(y);
  for (let u = 0; u < N; u++) {
    const kk = ck(X[2 * u], X[2 * u + 1]);
    if (!cell.has(kk)) cell.set(kk, []);
    cell.get(kk).push(u);
  }
  const add = [];
  for (let u = 0; u < N; u++) {
    const cx = Math.floor(X[2 * u]),
      cy = Math.floor(X[2 * u + 1]);
    for (let dx = -1; dx <= 1; dx++)
      for (let dy = -1; dy <= 1; dy++) {
        const L = cell.get(cx + dx + ',' + (cy + dy));
        if (!L) continue;
        for (const v of L) {
          if (v <= u) continue;
          const d = Math.hypot(X[2 * u] - X[2 * v], X[2 * u + 1] - X[2 * v + 1]);
          if (d > 0.8 || Math.abs(Z[u] - Z[v]) > 8) continue;
          const m = Math.max(1, d * 10);
          if (!have.has(u * N + v)) add.push(u, v, 2, 0, m);
          if (!have.has(v * N + u)) add.push(v, u, 2, 0, m);
        }
      }
  }
  // Jonctions visibles sur le plan officiel 2026-27 mais absentes des tracés OSM (haut d'une piste ↔ piste ou gare voisine)
  /** @type {(ty: number, ref: number) => number[]} */
  const nodesOf = (ty, ref) => {
    const S = new Set();
    for (let i = 0; i < E.length; i += 5)
      if (E[i + 2] === ty && E[i + 3] === ref) {
        S.add(E[i]);
        S.add(E[i + 1]);
      }
    return [...S];
  };
  /** @type {(n: string, c: string) => number[]} */
  const pis = (n, c) => PI.flatMap((p, i) => (p.n && cle(p.n) === n && p.c === c ? [i] : []));
  /** @type {(n: string, e: string) => number[]} */
  const lEnd = (n, e) => {
    const i = LI.findIndex(l => cle(l.n) === n);
    for (let j = 0; j < E.length; j += 5) if (E[j + 2] === 1 && E[j + 3] === i) return [e === 'top' ? E[j + 1] : E[j]];
    return [];
  };
  /** @type {(ids: number[], e: string) => number} */
  const endOf = (ids, e) => {
    let b = -1;
    ids.forEach(i =>
      nodesOf(0, i).forEach(u => {
        if (b < 0 || (e === 'top' ? Z[u] > Z[b] : Z[u] < Z[b])) b = u;
      })
    );
    return b;
  };
  /** @type {(u: number, cands: number[]) => number} */
  const link = (u, cands) => {
    let b = -1,
      bd = 1e9;
    cands.forEach(v => {
      const d = Math.hypot(X[2 * u] - X[2 * v], X[2 * u + 1] - X[2 * v + 1]);
      if (d < bd && v !== u) {
        bd = d;
        b = v;
      }
    });
    if (b < 0 || bd > 60) return 0;
    const m = Math.max(1, bd * 10);
    add.push(u, b, 2, 0, m, b, u, 2, 0, m);
    return 1;
  };
  let joins = 0;
  for (const [a, c, e, to] of PLAN_JONCTIONS) {
    const u = endOf(pis(a, c), e);
    if (u < 0) continue;
    const cands = to[0] === 'l' ? lEnd(to[1], to[2]) : pis(to[1], to[2]).flatMap(i => nodesOf(0, i));
    joins += link(u, cands);
  }
  // Sentiers piétons d'hiver entre deux gares (plan-officiel.js), à pied ou en ski de fond seulement
  for (const [a, ea, b, eb] of SENTIERS_PIETONS) {
    const u = lEnd(a, ea)[0],
      v = lEnd(b, eb)[0];
    if (u === undefined || v === undefined) continue;
    add.push(u, v, 7, 0, Math.max(1, Math.hypot(X[2 * u] - X[2 * v], X[2 * u + 1] - X[2 * v + 1]) * 10));
  }
  // Petite côte au milieu d'une piste presque plate : à pied, dans l'autre sens aussi. Sans elle, le pied des Merles
  // était un cul-de-sac, à 45 m et 5 m de dénivelé de la suite.
  const deja = new Set();
  for (let i = 0; i < E.length; i += 5) if (E[i + 2] !== 4) deja.add(E[i] * N + E[i + 1]);
  for (let i = 0; i < E.length; i += 5) {
    const [u, v, t, r, L] = E.slice(i, i + 5);
    if (t !== 0 || PI[r].c === 'h' || L > COTE_LONGUEUR || Z[u] - Z[v] > COTE_MONTEE || deja.has(v * N + u)) continue;
    add.push(v, u, 2, 0, L);
  }
  // Remontées conseillées aux débutants pour rentrer, et remontées permises aux piétons (sauf tapis et téléskis) :
  // la redescente doit exister dans le réseau. Celle des piétons (descP) n'est pas proposée aux skieurs.
  LI.forEach((l, i) => {
    const pieton = !!(l.acc && l.acc.pieton && !l.acc.montee) && l.t !== 'Tapis' && l.t !== 'Téléski';
    if (!l.beg && !pieton) return;
    let up = null,
      down = false;
    for (let j = 0; j < E.length; j += 5) {
      if (E[j + 3] !== i) continue;
      if (E[j + 2] === 1) up = [E[j], E[j + 1], E[j + 4]];
      if (E[j + 2] === 3) down = true;
    }
    if (up && !down) {
      add.push(up[1], up[0], 3, i, up[2]);
      if (!l.beg) l.descP = true;
    }
  });
  g.e = E.concat(add);
  g.stitched = add.length / 5;
  g.joins = joins;
  return g;
}
// Range les arêtes par nœud de départ dans des tableaux typés (rapides et compacts en mémoire)
/**
 * @param {ReseauBrut} g
 * @returns {Reseau}
 */
export function compacterReseau(g) {
  const N = g.z.length,
    E = g.e,
    M = E.length / 5;
  const cnt = new Int32Array(N + 1);
  for (let i = 0; i < M; i++) cnt[E[i * 5] + 1]++;
  for (let i = 0; i < N; i++) cnt[i + 1] += cnt[i];
  const to = new Int32Array(M),
    ty = new Int8Array(M),
    rf = new Int32Array(M),
    ln = new Float32Array(M),
    fill = cnt.slice(0, N);
  for (let i = 0; i < M; i++) {
    const j = fill[E[i * 5]]++;
    to[j] = E[i * 5 + 1];
    ty[j] = E[i * 5 + 2];
    rf[j] = E[i * 5 + 3];
    ln[j] = E[i * 5 + 4];
  }
  const fr = new Int32Array(M);
  for (let u = 0; u < N; u++) for (let j = cnt[u]; j < cnt[u + 1]; j++) fr[j] = u;
  /** @type {[number, number][]} */
  const lift = [];
  for (let j = 0; j < M; j++) if (ty[j] === 1) lift[rf[j]] = [fr[j], to[j]];
  return { N, X: g.n, Z: g.z, off: cnt, to, ty, rf, ln, fr, lift, stitched: g.stitched, joins: g.joins };
}
// Bouts de réseau reliés à rien, comme le tapis « Snowtubing » de Val Claret (2 nœuds) : un départ les ignore. Sinon, à
// côté du tapis, « Ma position » ne menait nulle part.
const BOUT_MIN = 10; // nœuds
/** @type {(G: Reseau) => number[]} nœuds reliés au reste du réseau (tous, si le réseau entier est tout petit) */
function noeudsRelies(G) {
  const chef = Array.from({ length: G.N }, (_, i) => i),
    tete = (/** @type {number} */ i) => {
      while (chef[i] !== i) i = chef[i] = chef[chef[i]];
      return i;
    };
  for (let j = 0; j < G.ty.length; j++) chef[tete(G.fr[j])] = tete(G.to[j]);
  const tous = chef.map((_, i) => i),
    taille = new Int32Array(G.N);
  for (const i of tous) taille[tete(i)]++;
  const relies = tous.filter(i => taille[tete(i)] >= BOUT_MIN);
  return relies.length ? relies : tous;
}
// Grille de recherche des nœuds du réseau (cases de 300 m) : on ne regarde que les cases autour du point
// au lieu des 6 000 nœuds, ce qui compte pendant le guidage GPS (appelé à chaque nouvelle position).
const TAILLE_CASE = 30;
/**
 * @param {Reseau} G
 * @param {boolean} relie seulement les nœuds reliés au reste du réseau
 * @returns {Grille}
 */
function grilleDe(G, relie) {
  const cleGrille = relie ? 'gridRelies' : 'grid';
  if (G[cleGrille]) return G[cleGrille];
  let x0 = Infinity,
    y0 = Infinity,
    x1 = -Infinity,
    y1 = -Infinity;
  for (let i = 0; i < G.N; i++) {
    x0 = Math.min(x0, G.X[2 * i]);
    x1 = Math.max(x1, G.X[2 * i]);
    y0 = Math.min(y0, G.X[2 * i + 1]);
    y1 = Math.max(y1, G.X[2 * i + 1]);
  }
  const nx = Math.floor((x1 - x0) / TAILLE_CASE) + 1,
    ny = Math.floor((y1 - y0) / TAILLE_CASE) + 1,
    cells = Array.from({ length: nx * ny }, () => /** @type {number[]} */ ([]));
  for (const i of relie ? noeudsRelies(G) : Array(G.N).keys())
    cells[Math.floor((G.X[2 * i + 1] - y0) / TAILLE_CASE) * nx + Math.floor((G.X[2 * i] - x0) / TAILLE_CASE)].push(i);
  return (G[cleGrille] = { x0, y0, nx, ny, cells });
}
/** @type {(g: Grille, v: number, v0: number, n: number) => number} */
const caseDe = (g, v, v0, n) => Math.min(n - 1, Math.max(0, Math.floor((v - v0) / TAILLE_CASE)));
// Nœud le plus proche (à égalité, le plus petit numéro, comme un parcours complet)
/**
 * Nœud du réseau le plus proche du point (x, y).
 * @type {(G: Reseau, x: number, y: number, relie?: boolean) => number}
 */
export const noeudProche = (G, x, y, relie = false) => {
  const g = grilleDe(G, relie),
    cx = caseDe(g, x, g.x0, g.nx),
    cy = caseDe(g, y, g.y0, g.ny);
  let b = -1,
    bd = Infinity;
  /** @type {(i: number, j: number) => void} */
  const look = (i, j) => {
    if (i < 0 || j < 0 || i >= g.nx || j >= g.ny) return;
    for (const n of g.cells[j * g.nx + i]) {
      const d = (G.X[2 * n] - x) ** 2 + (G.X[2 * n + 1] - y) ** 2;
      if (d < bd || (d === bd && n < b)) {
        bd = d;
        b = n;
      }
    }
  };
  // anneaux de cases de plus en plus larges ; au-delà de l'anneau r, tout nœud est à plus de r cases
  for (let r = 0, rMax = Math.max(g.nx, g.ny); r <= rMax; r++) {
    if (r === 0) look(cx, cy);
    else
      for (let k = -r; k <= r; k++) {
        look(cx + k, cy - r);
        look(cx + k, cy + r);
        if (k > -r && k < r) {
          look(cx - r, cy + k);
          look(cx + r, cy + k);
        }
      }
    if (b >= 0 && bd <= (r * TAILLE_CASE) ** 2) break;
  }
  return Math.max(b, 0);
};
// Plusieurs nœuds proches (≈300 m) : la position GPS ou un point libre peut tomber sur une piste d'un autre niveau ou un bout isolé du réseau
/**
 * Nœuds proches du point (x, y), du plus près au plus loin.
 * @type {(G: Reseau, x: number, y: number, relie?: boolean) => number[]}
 */
export const noeudsProches = (G, x, y, relie = false) => {
  const g = grilleDe(G, relie),
    b = noeudProche(G, x, y, relie),
    lim = Math.max(((G.X[2 * b] - x) ** 2 + (G.X[2 * b + 1] - y) ** 2) * 4, 900),
    R = Math.sqrt(lim),
    c = [];
  for (let j = caseDe(g, y - R, g.y0, g.ny); j <= caseDe(g, y + R, g.y0, g.ny); j++)
    for (let i = caseDe(g, x - R, g.x0, g.nx); i <= caseDe(g, x + R, g.x0, g.nx); i++)
      for (const n of g.cells[j * g.nx + i]) {
        const d = (G.X[2 * n] - x) ** 2 + (G.X[2 * n + 1] - y) ** 2;
        if (d <= lim) c.push([d, n]);
      }
  c.sort((p, q) => p[0] - q[0] || p[1] - q[1]);
  return c.slice(0, 10).map(v => v[1]);
};
// Départ d'un trajet : sans les nœuds nettement plus hauts que le plus proche. On n'y remonte pas à pied, et partir de
// là « gratuitement » annonçait un retour à skis sans remontée alors qu'il en fallait une.
const MONTEE_MAX = 5; // mètres
/** @type {(G: Reseau, x: number, y: number) => number[]} */
export const noeudsDepart = (G, x, y) => {
  const c = noeudsProches(G, x, y, true);
  return c.filter(n => G.Z[n] - G.Z[c[0]] <= MONTEE_MAX);
};
// Nœuds d'arrivée d'un village (identifiant de VILLAGES, ex. 'lac') : le bas de ses remontées
/**
 * @param {Reseau} G
 * @param {Remontee[]} LI
 * @param {string} village
 * @returns {number[]}
 */
export function noeudsVillage(G, LI, village) {
  const v = VILLAGES.find(x => x[0] === village);
  if (!v) return [];
  return v[2]
    .map(n => LI.findIndex(l => l.n === n))
    .filter(i => i >= 0 && G.lift[i])
    .map(i => G.lift[i][0]);
}
