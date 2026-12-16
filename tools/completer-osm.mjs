// Complète data.json avec les données à jour d'OpenStreetMap (service Overpass) :
// santé (pharmacies, médecins), location de skis, snowparks, et ce qui manque aux restaurants
// (horaires, téléphone, site, cuisine, réservation), au damage des pistes et aux places des remontées.
// Usage : npm run osm   (puis npm run sw et npm test) ; ou npm run osm -- reponse-overpass.json
// Les points santé, location et snowpark sont remplacés à chaque fois ; le reste n'est que complété.
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const FILE = join(ROOT, 'data.json');
// serveurs Overpass essayés dans l'ordre
const HOSTS = ['overpass-api.de', 'overpass.kumi.systems', 'overpass.private.coffee'];
// zone de la carte (BB de js/05-carte.js) : sud, ouest, nord, est
const BBOX = '45.385,6.84,45.535,7.11';
const QUERY = `[out:json][timeout:120];
(
 nwr[amenity~"^(pharmacy|doctors|clinic|hospital|ski_rental)$"](${BBOX});
 nwr[healthcare](${BBOX});
 nwr[shop=ski](${BBOX});
 nwr[rental~"ski"](${BBOX});
 nwr[amenity~"^(restaurant|cafe|fast_food|bar|pub)$"](${BBOX});
 way["piste:type"="downhill"](${BBOX});
 nwr["piste:type"="snow_park"](${BBOX});
 way[aerialway](${BBOX});
);
out center tags;`;

const key = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const PRJ = (lo, la) => [+((lo - 6.85) * 7808.063).toFixed(1), +((45.53 - la) * 11114).toFixed(1)];
const pos = e => {
  const c = e.center || e;
  return c.lon !== undefined ? PRJ(c.lon, c.lat) : null;
};
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
// villages (VIL de js/02-constantes.js) : santé et location à moins de 1,5 km, sinon position OSM douteuse
const VIL = [
  [1003, 906],
  [890, 765],
  [1257, 880],
  [425, 705],
  [380, 850],
  [520, 630],
  [590, 355],
  [570, 250]
];
const nearVil = p => VIL.some(v => dist(p, v) < 150);
// snowpark déjà dans l'appli (EXTRA x17 de js/02-constantes.js, télésiège des Merles)
const MERLES = [203.6, 780.5];
const SANTE = { pharmacy: 'Pharmacie', doctors: 'Médecin', clinic: 'Centre médical', hospital: 'Hôpital' };
const HC = {
  pharmacy: 'Pharmacie',
  doctor: 'Médecin',
  centre: 'Centre médical',
  clinic: 'Centre médical',
  hospital: 'Hôpital'
};
const NIV = { novice: 'débutant', easy: 'facile', intermediate: 'moyen', advanced: 'difficile', expert: 'expert' };

const pause = ms => new Promise(r => setTimeout(r, ms));
async function download() {
  for (const h of HOSTS)
    for (let essai = 1; essai <= 2; essai++) {
      try {
        const r = await fetch(`https://${h}/api/interpreter`, {
          method: 'POST',
          // certains serveurs refusent l'identifiant par défaut de Node (« node ») avec une erreur 429
          headers: { 'User-Agent': 'carte-ski/1.0 (mise a jour de data.json)' },
          body: new URLSearchParams({ data: QUERY }),
          signal: AbortSignal.timeout(180000)
        });
        if (!r.ok) throw new Error('HTTP ' + r.status);
        const t = await r.text();
        // en cas de panne, le serveur répond 200 avec un message d'erreur en XML
        if (!t.startsWith('{'))
          throw new Error(
            'réponse invalide : ' +
              t
                .replace(/<[^>]+>/g, ' ')
                .replace(/\s+/g, ' ')
                .slice(-160)
          );
        const j = JSON.parse(t);
        if (j.remark && /error/i.test(j.remark)) throw new Error(j.remark);
        console.log(`${h} : ${j.elements.length} éléments (données OSM du ${j.osm3s.timestamp_osm_base})`);
        return j.elements;
      } catch (e) {
        console.warn(`${h} : échec (${e.message})${essai === 1 ? ', nouvel essai dans une minute' : ''}`);
        if (essai === 1) await pause(60000);
      }
    }
  throw new Error('aucun serveur Overpass ne répond');
}

// npm run osm -- fichier.json : utilise une réponse Overpass déjà téléchargée au lieu d'interroger les serveurs
const O = process.argv[2] ? JSON.parse(readFileSync(process.argv[2], 'utf8')).elements : await download();
const D = JSON.parse(readFileSync(FILE, 'utf8'));
const stats = {};
const inc = k => (stats[k] = (stats[k] || 0) + 1);
D.pois = D.pois.filter(o => !['sante', 'loc', 'park'].includes(o.t));
const ids = new Set([...D.pistes, ...D.lifts, ...D.pois].map(x => x.id));
const phone = t => t.phone || t['contact:phone'];
const web = t => t.website || t['contact:website'];
function add(e, t, sb) {
  const tg = e.tags,
    p = pos(e);
  if (!p) return;
  const id = 'o:' + e.type[0] + e.id;
  if (ids.has(id)) return;
  if (!nearVil(p)) return inc('écarté (loin des villages)');
  const o = { id, t, x: p[0], y: p[1], n: tg.name || sb, sb };
  for (const [k, v] of [
    ['op', tg.opening_hours],
    ['ph', phone(tg)],
    ['we', web(tg)]
  ])
    if (v) o[k] = v;
  D.pois.push(o);
  ids.add(id);
  inc(t);
}

const restos = D.pois.filter(o => o.t === 'resto' && o.n);
const parks = [];
for (const e of O) {
  const tg = e.tags || {},
    a = tg.amenity,
    hc = tg.healthcare;
  if (SANTE[a] || HC[hc]) add(e, 'sante', SANTE[a] || HC[hc]);
  else if (tg.shop === 'ski' || a === 'ski_rental' || /ski/.test(tg.rental || '')) {
    if (tg.name)
      add(e, 'loc', a === 'ski_rental' || /ski/.test(tg.rental || '') ? 'Location de skis' : 'Magasin de ski');
  } else if (tg['piste:type'] === 'snow_park' && !/movie/.test(key(tg.name || ''))) {
    const p = pos(e);
    if (p) parks.push({ p, n: tg.name, d: tg['piste:difficulty'] });
  } else if (/^(restaurant|cafe|fast_food|bar|pub)$/.test(a || '') && tg.name) {
    const p = pos(e);
    const m = p && restos.filter(o => key(o.n) === key(tg.name) && dist([o.x, o.y], p) < 40);
    if (!m || m.length !== 1) continue;
    for (const [k, v] of [
      ['op', tg.opening_hours],
      ['ph', phone(tg)],
      ['we', web(tg)],
      ['cu', tg.cuisine],
      ['rs', tg.reservation]
    ])
      if (v && !(k in m[0])) {
        m[0][k] = v;
        inc('restaurant +' + k);
      }
  }
}

// snowparks : les zones à moins de 500 m l'une de l'autre forment un seul point
const groups = [];
for (const { p, n, d } of parks) {
  let g = groups.find(g => dist([g.x, g.y], p) < 50);
  if (!g) groups.push((g = { x: p[0], y: p[1], n: [], d: new Set() }));
  if (n && !g.n.includes(n)) g.n.push(n);
  if (NIV[d]) g.d.add(d);
}
groups
  .filter(g => dist([g.x, g.y], MERLES) > 60)
  .forEach((g, i) => {
    const noms = g.n.filter(n => key(n) !== 'snow park');
    const o = {
      id: 'o:park' + (i + 1),
      t: 'park',
      x: g.x,
      y: g.y,
      n: 'Snowpark' + (noms.length ? ' : ' + noms.join(', ') : '')
    };
    if (g.d.size)
      o.sb =
        'Niveau ' +
        Object.keys(NIV)
          .filter(d => g.d.has(d))
          .map(d => NIV[d])
          .join(', ');
    D.pois.push(o);
    inc('park');
  });

// damage : toutes les portions OSM d'une même piste doivent être d'accord
const gr = new Map();
for (const e of O) {
  const tg = e.tags || {},
    n = tg['piste:name'] || tg.name;
  if (tg['piste:type'] === 'downhill' && tg['piste:grooming'] && n) {
    if (!gr.has(key(n))) gr.set(key(n), new Set());
    gr.get(key(n)).add(tg['piste:grooming']);
  }
}
for (const p of D.pistes) {
  const s = p.g === null && p.n && gr.get(key(p.n));
  if (s && s.size === 1) {
    const g = [...s][0];
    if (['classic', 'mogul', 'backcountry'].includes(g)) {
      p.g = g;
      inc('piste +damage');
    }
  }
}

// places des remontées
const occ = new Map();
for (const e of O) {
  const tg = e.tags || {};
  if (tg.aerialway && tg.name && tg['aerialway:occupancy']) occ.set(key(tg.name), tg['aerialway:occupancy']);
}
for (const l of D.lifts)
  if (!l.o && occ.has(key(l.n))) {
    l.o = occ.get(key(l.n));
    inc('remontée +places');
  }

writeFileSync(FILE, JSON.stringify(D));
console.log(stats);
console.log('data.json mis à jour : lancez npm run sw puis npm test.');
