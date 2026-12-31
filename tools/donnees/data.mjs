/*
 * Génère data.json (pistes, remontées, points d'intérêt) à partir de l'extrait OpenStreetMap figé (osm.json),
 * du relief (mnt.bin.gz) et de corrections.json, en gardant les identifiants du data.json actuel.
 *
 *   node tools/donnees/data.mjs [--osm tools/donnees/osm.json] [--ancien data.json]
 *                               [--sortie tools/donnees/sortie/data.json]
 *
 * Le résultat va dans tools/donnees/sortie/, jamais à la place du data.json de l'appli : celui-ci a depuis été corrigé et
 * complété à la main (santé, locations de skis, snowparks, commerces…), ce que ce script ne sait pas refaire.
 *
 * Identifiants : favoris, journées et rendez-vous enregistrés sur les téléphones désignent pistes, remontées et
 * points par leur id. Une piste ou un point qui recouvre un élément de l'ancien data.json en reprend l'id (et l'ordre) ;
 * les nouveaux sont ajoutés à la fin. La table « old » (ids des toutes premières versions) est recopiée.
 *
 * Règles retrouvées sur le data.json d'origine (OSM a évolué depuis : le résultat n'est pas identique) :
 *  - pistes : chemins piste:type=downhill (sauf surfaces area=yes) ; même nom et chemins qui se touchent = une piste ;
 *    chemin sans nom = une piste à lui seul ; couleur = la plus difficile (vert < bleu < rouge < hors-piste < noir) ;
 *    chaque chemin est orienté dans le sens de la descente et simplifié à 7 m près (Douglas-Peucker) ;
 *  - profil (pr) : 32 points également espacés sur le plus long chemin de la piste ; pL = sa longueur ;
 *    pente moyenne (avg) et maxi (max, sur 100 m) en % ; orientation (asp) = direction de la descente, en degrés ;
 *    ensoleillement (sun) = un chiffre de 0 à 9 par créneau de 30 min de 8:00 à 18:00 (part du profil au soleil) ;
 *  - remontées : nom, type, places, longueur, altitudes du bas et du haut, vitesse (corrections.json) ;
 *    les funiculaires souterrains, absents des remontées OSM, sont repris de l'ancien data.json ;
 *  - points : nœuds OSM (pas les bâtiments) dans le cadre de la carte : sommets nommés, points de vue,
 *    restaurants (amenity=restaurant seulement), bancs, pique-niques, abris.
 */
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { BB, ICI, KX, KY, RACINE, altitude, ecrireJSON, key, lireJSON, options, r1 } from './commun.mjs';
import { H as MH, L as ML, creneaux, masque, jourCalques, reliefMoyen } from './relief.mjs';

const TOL = 0.7; // simplification : 7 m
// Cadre des points d'intérêt, en coordonnées de carte (6,85° à 7,095° E, 45,39° à 45,53° N)
const CADRE = [0, 0, 1913, 1556];
const RANG = { v: 1, b: 2, r: 3, f: 4, n: 5 };
const COULEUR = { novice: 'v', easy: 'b', intermediate: 'r', advanced: 'n', expert: 'n', freeride: 'f', extreme: 'n' };
const TYPES = {
  gondola: 'Télécabine',
  cable_car: 'Téléphérique',
  chair_lift: 'Télésiège',
  mixed_lift: 'Télécabine',
  platter: 'Téléski',
  't-bar': 'Téléski',
  'j-bar': 'Téléski',
  drag_lift: 'Téléski',
  magic_carpet: 'Tapis',
  rope_tow: 'Fil neige'
};

// Projection sans arrondi (calculs) ; les coordonnées écrites sont arrondies au dixième.
const xy = n => [(n.lon - 6.85) * KX, (45.53 - n.lat) * KY];
const long = P => P.slice(1).reduce((s, p, i) => s + Math.hypot(p[0] - P[i][0], p[1] - P[i][1]) * 10, 0);

function ecart(p, a, b) {
  const dx = b[0] - a[0],
    dy = b[1] - a[1],
    L = Math.hypot(dx, dy);
  return L ? Math.abs((p[0] - a[0]) * dy - (p[1] - a[1]) * dx) / L : Math.hypot(p[0] - a[0], p[1] - a[1]);
}
// Douglas-Peucker (distance à la droite)
export function simplifier(P, eps = TOL) {
  if (P.length < 3) return P;
  let mi = 0,
    md = 0;
  for (let i = 1; i < P.length - 1; i++) {
    const d = ecart(P[i], P[0], P.at(-1));
    if (d > md) ((md = d), (mi = i));
  }
  if (md <= eps) return [P[0], P.at(-1)];
  return simplifier(P.slice(0, mi + 1), eps)
    .slice(0, -1)
    .concat(simplifier(P.slice(mi), eps));
}
const plat = P => P.flat().map(r1);

// Point à la distance d (m) le long d'une ligne
function auPas(P, pas) {
  const out = [P[0]];
  let reste = pas;
  for (let i = 1; i < P.length; i++) {
    let [ax, ay] = P[i - 1];
    const [bx, by] = P[i];
    let seg = Math.hypot(bx - ax, by - ay) * 10;
    while (seg >= reste) {
      const t = reste / seg;
      ax += (bx - ax) * t;
      ay += (by - ay) * t;
      out.push([ax, ay]);
      seg -= reste;
      reste = pas;
    }
    reste -= seg;
  }
  return out;
}
function profil(P, n = 32) {
  const L = long(P),
    pts = [];
  let i = 1,
    acc = 0;
  for (let k = 0; k < n; k++) {
    const cible = (L * k) / (n - 1);
    while (i < P.length - 1 && acc + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]) * 10 < cible) {
      acc += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]) * 10;
      i++;
    }
    const sl = Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]) * 10,
      t = sl ? Math.min(1, (cible - acc) / sl) : 0;
    pts.push([P[i - 1][0] + (P[i][0] - P[i - 1][0]) * t, P[i - 1][1] + (P[i][1] - P[i - 1][1]) * t]);
  }
  return pts;
}

function lireOSM(osm) {
  const N = new Map(),
    W = [];
  // un nœud peut figurer deux fois (avec ses étiquettes, puis sans, comme point d'un chemin) : garder la version complète
  for (const e of osm.elements) if (e.type === 'node' && !N.get(e.id)?.tags) N.set(e.id, e);
  for (const e of osm.elements) if (e.type === 'way' && e.tags) W.push(e);
  return { N, W, pts: w => w.nodes.map(i => xy(N.get(i))) };
}

/* ---------- Pistes ---------- */
function pistes(o, masques) {
  const chemins = o.W.filter(
    w => w.tags['piste:type'] === 'downhill' && w.tags.area !== 'yes' && w.nodes.length > 1
  ).map(w => {
    let P = o.pts(w),
      nd = [...w.nodes];
    if (altitude(...P[0]) < altitude(...P.at(-1))) ((P = P.reverse()), nd.reverse());
    return { w, P, nd, nom: (w.tags.name || w.tags['piste:name'] || '').trim() };
  });
  // regroupement : même nom + chemins qui se touchent (nœud commun)
  const groupes = [],
    vu = new Set();
  for (const c of chemins) {
    if (vu.has(c)) continue;
    const g = [c];
    vu.add(c);
    if (c.nom)
      for (let k = 0; k < g.length; k++) {
        const ns = new Set(g[k].nd);
        for (const d of chemins)
          if (!vu.has(d) && key(d.nom) === key(c.nom) && d.nd.some(n => ns.has(n))) (vu.add(d), g.push(d));
      }
    groupes.push(g);
  }
  return groupes.map(g => {
    const cs = g.map(c => COULEUR[c.w.tags['piste:difficulty']] || 'b');
    const c = cs.reduce((a, b) => (RANG[b] > RANG[a] ? b : a));
    const dam = {};
    for (const x of g) {
      const v = (x.w.tags['piste:grooming'] || '').split(/[;+]/)[0];
      if (['classic', 'backcountry', 'mogul'].includes(v)) dam[v] = (dam[v] || 0) + long(x.P);
    }
    const gv = Object.keys(dam).sort((a, b) => dam[b] - dam[a])[0] || null;
    const principal = g.reduce((a, b) => (long(b.P) > long(a.P) ? b : a)).P;
    const zs = g.flatMap(x => x.P.map(p => altitude(...p)));
    const top = Math.round(Math.max(...zs)),
      bot = Math.round(Math.min(...zs));
    const pts = profil(principal),
      pr = pts.map(p => Math.round(altitude(...p)));
    const pL = Math.round(long(principal));
    // pente maxi : sur 100 m, points tous les 20 m, sur tous les chemins de la piste
    let max = 0;
    for (const x of g) {
      const z = auPas(x.P, 20).map(p => altitude(...p));
      for (let i = 0; i + 5 < z.length; i++) max = Math.max(max, (z[i] - z[i + 5]) / 1);
    }
    const [x0, y0] = principal[0],
      [x1, y1] = principal.at(-1);
    const sun = masques
      .map(m => {
        const v = pts.reduce((s, [x, y]) => s + m(x, y), 0) / pts.length;
        return Math.round(v * 9);
      })
      .join('');
    return {
      nom: g[0].nom,
      p: {
        n: g[0].nom,
        c,
        L: Math.round(g.reduce((s, x) => s + long(x.P), 0)),
        g: gv,
        top,
        bot,
        dz: top - bot,
        avg: pL ? Math.round(((pr[0] - pr.at(-1)) / pL) * 100) : 0,
        max: Math.round(max),
        pr,
        pL,
        s: g.map(x => plat(simplifier(x.P))),
        sun,
        asp: Math.round(((Math.atan2(x1 - x0, -(y1 - y0)) * 180) / Math.PI + 360) % 360),
        alt: Math.round((top + bot) / 2)
      }
    };
  });
}

/* ---------- Remontées ---------- */
function remontees(o, corr, ancien) {
  const fixe = new Set(corr.telesiegesPinceFixe.map(key));
  const out = [];
  for (const w of o.W) {
    const t = TYPES[w.tags.aerialway];
    if (!t || !w.tags.name) continue;
    const P = o.pts(w);
    let v = corr.vitesses[t];
    if (t === 'Télésiège' && fixe.has(key(w.tags.name))) v = corr.vitesses['Télésiège à pince fixe'];
    // sens de montée : du plus bas au plus haut
    const Q = altitude(...P[0]) > altitude(...P.at(-1)) ? [...P].reverse() : P;
    out.push({
      n: w.tags.name.trim(),
      t,
      o: w.tags['aerialway:occupancy'] ?? null,
      L: Math.round(long(Q)),
      bot: Math.round(altitude(...Q[0])),
      top: Math.round(altitude(...Q.at(-1))),
      v,
      s: plat(simplifier(Q))
    });
  }
  // funiculaires (souterrains, hors des remontées OSM) : repris tels quels
  for (const l of ancien.lifts) if (l.ap && !out.some(m => key(m.n) === key(l.n))) out.push({ ...l });
  return out;
}

/* ---------- Points d'intérêt ---------- */
function points(o) {
  const out = [];
  const type = t =>
    t.natural === 'peak'
      ? 'pic'
      : t.tourism === 'viewpoint'
        ? 'vue'
        : t.amenity === 'restaurant'
          ? 'resto'
          : t.amenity === 'bench'
            ? 'banc'
            : t.tourism === 'picnic_site' || t.leisure === 'picnic_table'
              ? 'pique'
              : t.amenity === 'shelter'
                ? 'abri'
                : null;
  // points OSM seulement (pas les bâtiments), dans le cadre de la carte
  for (const e of o.N.values()) {
    if (!e.tags) continue;
    const t = type(e.tags);
    if (!t || (t === 'pic' && !e.tags.name)) continue;
    const [x, y] = xy(e);
    if (x < CADRE[0] || x > CADRE[2] || y < CADRE[1] || y > CADRE[3]) continue;
    const p = { t, x: r1(x), y: r1(y) };
    if (e.tags.name) p.n = e.tags.name.trim();
    if (t === 'resto') p.vil = 0;
    if (e.tags.ele) p.e = String(e.tags.ele);
    else if (t === 'resto') p.e = String(Math.round(altitude(x, y)));
    if (t === 'resto') {
      if (e.tags.opening_hours) p.op = e.tags.opening_hours;
      if (e.tags.cuisine) p.cu = e.tags.cuisine;
      const site = e.tags.website || e.tags['contact:website'];
      if (site) p.we = site;
      const tel = e.tags.phone || e.tags['contact:phone'];
      if (tel) p.ph = tel;
    }
    if (t === 'banc' && e.tags.backrest) p.ba = e.tags.backrest;
    out.push(p);
  }
  return out;
}

/* ---------- Identifiants stables ---------- */
// Pistes : part des sommets de la nouvelle piste à moins de 20 m d'un sommet de l'ancienne.
function relierPistes(nouv, anc) {
  const grille = new Map();
  anc.forEach((p, i) =>
    p.s.forEach(s => {
      for (let k = 0; k < s.length; k += 2) {
        const c = Math.round(s[k] / 2) + ',' + Math.round(s[k + 1] / 2);
        if (!grille.has(c)) grille.set(c, new Set());
        grille.get(c).add(i);
      }
    })
  );
  const paires = [];
  nouv.forEach((p, j) => {
    const cpt = new Map();
    let n = 0;
    p.s.forEach(s => {
      for (let k = 0; k < s.length; k += 2) {
        n++;
        const vus = new Set();
        const cx = Math.round(s[k] / 2),
          cy = Math.round(s[k + 1] / 2);
        for (let dx = -1; dx <= 1; dx++)
          for (let dy = -1; dy <= 1; dy++) for (const i of grille.get(cx + dx + ',' + (cy + dy)) || []) vus.add(i);
        for (const i of vus) cpt.set(i, (cpt.get(i) || 0) + 1);
      }
    });
    for (const [i, c] of cpt) {
      const sc = c / n + (key(anc[i].n) === key(p.n) ? 0.5 : 0) + (anc[i].c === p.c ? 0.1 : 0);
      if (c / n >= 0.5) paires.push([sc, i, j]);
    }
  });
  return apparier(paires);
}
function apparier(paires) {
  paires.sort((a, b) => b[0] - a[0]);
  const ai = new Map(),
    pris = new Set();
  for (const [, i, j] of paires) if (!pris.has(i) && !ai.has(j)) (ai.set(j, i), pris.add(i));
  return ai; // nouvel indice -> ancien indice
}
function relierPoints(nouv, anc) {
  const paires = [];
  nouv.forEach((p, j) =>
    anc.forEach((a, i) => {
      if (a.t !== p.t) return;
      const d = Math.hypot(a.x - p.x, a.y - p.y);
      if (d <= 10) paires.push([(a.n || '') === (p.n || '') ? 20 - d : 10 - d, i, j]);
    })
  );
  return apparier(paires);
}
// Garde l'ordre ancien pour les éléments repris, ajoute les nouveaux à la fin : [[élément, ancien ou null]…]
function ordonner(nouv, anc, lien, idNouveau) {
  const ancVers = new Map([...lien].map(([j, i]) => [i, j]));
  const out = [];
  anc.forEach((a, i) => ancVers.has(i) && out.push([{ id: a.id, ...nouv[ancVers.get(i)] }, a]));
  nouv.forEach((p, j) => !lien.has(j) && out.push([{ id: idNouveau(p), ...p }, null]));
  return out;
}

export function construireData(osm, corr, ancien) {
  const o = lireOSM(osm);
  const h = reliefMoyen();
  const masques = creneaux(jourCalques()).map(([, az, el]) => {
    const m = masque(h, az, el);
    return (x, y) => {
      const lo = x / KX + 6.85,
        la = 45.53 - y / KY;
      const i = Math.min(ML - 1, Math.max(0, Math.floor(((lo - BB[0]) / (BB[1] - BB[0])) * ML))),
        j = Math.min(MH - 1, Math.max(0, Math.floor(((BB[3] - la) / (BB[3] - BB[2])) * MH)));
      return m[j * ML + i];
    };
  });

  // pistes
  const np = pistes(o, masques).map(x => x.p);
  const lienP = relierPistes(np, ancien.pistes);
  const ids = new Set(ancien.pistes.map(p => p.id));
  let nu = Math.max(0, ...ancien.pistes.filter(p => p.id.startsWith('u:')).map(p => +p.id.slice(2))) + 1;
  const idPiste = p => {
    if (!p.n) return 'u:' + nu++;
    let id = 'p:' + key(p.n),
      k = 2;
    while (ids.has(id)) id = 'p:' + key(p.n) + '#' + k++;
    ids.add(id);
    return id;
  };
  const P = ordonner(np, ancien.pistes, lienP, idPiste).map(([p]) => p);

  // remontées : par nom
  const nl = remontees(o, corr, ancien);
  const lienL = new Map();
  nl.forEach((l, j) => {
    const i = ancien.lifts.findIndex(a => key(a.n) === key(l.n));
    if (i >= 0 && ![...lienL.values()].includes(i)) lienL.set(j, i);
  });
  const L = ordonner(nl, ancien.lifts, lienL, l => 'l:' + key(l.n)).map(([l]) => {
    const { id, n, t, o: places, L: lg, bot, top, v, s, ap } = l;
    return { id, n, t, o: places, L: lg, bot, top, v, s, ...(ap ? { ap } : {}) };
  });

  // points d'intérêt (« vil » : restaurant du village, repris de l'ancien point quand il existe)
  const no = points(o);
  const lienO = relierPoints(no, ancien.pois);
  // les lieux ajoutés depuis portent leur numéro OpenStreetMap (« o:n123 ») : hors du compte
  let nid = Math.max(...ancien.pois.map(p => +p.id.slice(2)).filter(Number.isFinite)) + 1;
  const O = ordonner(no, ancien.pois, lienO, () => 'o:' + nid++).map(([p, a]) => {
    if (p.t === 'resto') p.vil = a ? a.vil : +(+p.e < 2210);
    return p;
  });
  return {
    data: { pistes: P, lifts: L, pois: O, old: ancien.old },
    bilan: {
      pistes: [P.length, lienP.size, ancien.pistes.length],
      lifts: [L.length, lienL.size, ancien.lifts.length],
      pois: [O.length, lienO.size, ancien.pois.length]
    }
  };
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  const o = options({
    osm: join(ICI, 'osm.json'),
    ancien: join(RACINE, 'data.json'),
    sortie: join(ICI, 'sortie', 'data.json')
  });
  const { data, bilan } = construireData(lireJSON(o.osm), lireJSON(join(ICI, 'corrections.json')), lireJSON(o.ancien));
  const f = o.sortie;
  mkdirSync(dirname(f), { recursive: true });
  ecrireJSON(f, data);
  for (const [k, [n, repris, avant]] of Object.entries(bilan))
    console.log(`${k} : ${n} (${repris} repris sur ${avant}, ${n - repris} nouveaux, ${avant - repris} disparus)`);
  console.log('→ ' + f);
}
