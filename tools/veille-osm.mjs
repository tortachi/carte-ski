/*
 * Veille OpenStreetMap : repère ce qui a changé dans OSM (pistes de ski alpin et remontées) depuis la
 * dernière veille, et dit si cela touche une piste ou une remontée de data.json.
 *
 * data.json n'est jamais modifié ici : il a été corrigé à la main d'après le plan officiel. La comparaison se
 * fait donc avec la photo d'OSM prise à la veille précédente (tools/osm/reference.json), pas avec data.json :
 * ainsi une même différence n'est signalée qu'une fois.
 *
 *   node tools/veille-osm.mjs                       compare OSM à la référence, rapport à l'écran
 *   node tools/veille-osm.mjs --rapport R.md --maj  écrit aussi le rapport et met la référence à jour
 *   node tools/veille-osm.mjs --entree osm.json     utilise une réponse Overpass déjà téléchargée
 *
 * Dans les sessions cloud de Claude, lancer avec NODE_USE_ENV_PROXY=1 (le fetch de Node passe alors par le proxy).
 * Code de sortie : 0 = comparaison faite (avec ou sans changement), 2 = OSM injoignable.
 */
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CADRE_GEO, projeter } from '../js/base/constantes.js';
import { cle } from '../js/base/outils.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const REF = join(ROOT, 'tools', 'osm', 'reference.json');
const SERVEURS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://overpass.private.coffee/api/interpreter'
];
// seuils au-delà desquels un tracé est dit « modifié »
const SEUIL_LONG = 0.15, // 15 % de longueur en plus ou en moins…
  SEUIL_LONG_M = 50, // … et au moins 50 m
  SEUIL_BOUT = 5; // une extrémité déplacée de plus de 50 m (5 unités de carte)
const FRAICHEUR_J = 3; // âge maximal des données d'un serveur Overpass, en jours

const [W, E, S, N] = CADRE_GEO;
export const REQUETE =
  `[out:json][timeout:120];(` +
  `way["piste:type"="downhill"](${S},${W},${N},${E});` +
  `relation["piste:type"="downhill"](${S},${W},${N},${E});` +
  `way["aerialway"]["aerialway"!~"^(pylon|station|goods|zip_line)$"](${S},${W},${N},${E});` +
  `);out tags geom;`;

/* ---------- Téléchargement ---------- */
async function telecharger() {
  const erreurs = [];
  for (let essai = 0; essai < 3; essai++)
    for (const url of SERVEURS) {
      try {
        const r = await fetch(url, {
          method: 'POST',
          // les serveurs Overpass limitent les requêtes sans User-Agent explicite
          headers: { 'User-Agent': 'veille-osm/1.0 (comparaison hebdomadaire de pistes de ski)' },
          body: new URLSearchParams({ data: REQUETE }),
          signal: AbortSignal.timeout(180000)
        });
        const txt = await r.text();
        if (!r.ok || !txt.startsWith('{'))
          throw new Error(
            `HTTP ${r.status} ${txt
              .replace(/<[^>]*>/g, ' ')
              .slice(-200)
              .trim()}`
          );
        const d = JSON.parse(txt);
        if (d.remark && /error|timed out/i.test(d.remark)) throw new Error(d.remark);
        if (!d.elements?.length) throw new Error('réponse vide');
        // certains miroirs ont des mois de retard : en alternant, ils feraient apparaître de faux changements
        const age = (Date.now() - Date.parse(d.osm3s?.timestamp_osm_base)) / 864e5;
        if (!(age <= FRAICHEUR_J)) throw new Error(`données trop anciennes (${d.osm3s?.timestamp_osm_base})`);
        return { d, url };
      } catch (e) {
        erreurs.push(`${new URL(url).host} : ${e.message}`);
      }
      await new Promise(ok => setTimeout(ok, 5000 * (essai + 1)));
    }
  const err = new Error('OSM injoignable :\n' + erreurs.map(e => '  - ' + e).join('\n'));
  err.injoignable = true;
  throw err;
}

/* ---------- Résumé d'un élément OSM ---------- */
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
function longueur(pts) {
  let L = 0;
  for (let i = 1; i < pts.length; i++) L += dist(pts[i - 1], pts[i]);
  return L * 10; // unités de carte -> mètres
}
function traits(el) {
  if (el.geometry) return [el.geometry.map(g => projeter(g.lon, g.lat))];
  return (el.members || []).filter(m => m.geometry).map(m => m.geometry.map(g => projeter(g.lon, g.lat)));
}

// résumé d'un élément : ce qui compte pour la carte, rien de plus (pas d'horodatage, pas d'auteur)
export function resume(el) {
  const t = el.tags || {};
  const tr = traits(el).filter(p => p.length >= 2);
  if (!tr.length) return null;
  const r = {
    k: t.aerialway ? 'remontée' : 'piste',
    n: t.name || t['piste:name'] || t.ref || ''
  };
  if (t.aerialway) r.t = t.aerialway;
  else r.d = t['piste:difficulty'] || '';
  if (t.ref && t.ref !== r.n) r.ref = t.ref;
  if (t['piste:grooming']) r.g = t['piste:grooming'];
  r.L = Math.round(tr.reduce((s, p) => s + longueur(p), 0));
  r.a = tr[0][0].map(Math.round);
  r.b = tr.at(-1).at(-1).map(Math.round);
  return r;
}

export function photo(osm) {
  const out = {};
  for (const el of osm.elements) {
    const r = resume(el);
    if (r) out[el.type[0] + el.id] = r;
  }
  // tri par identifiant : le fichier reste stable d'une veille à l'autre
  return Object.fromEntries(Object.entries(out).sort(([a], [b]) => a.localeCompare(b)));
}

/* ---------- Comparaison ---------- */
const CHAMPS = { n: 'nom', d: 'difficulté', t: 'type', ref: 'référence', g: 'damage' };

export function comparer(avant, apres) {
  const ajouts = [],
    retraits = [],
    modifs = [];
  for (const [id, r] of Object.entries(apres)) {
    const v = avant[id];
    if (!v) {
      ajouts.push([id, r]);
      continue;
    }
    const quoi = [];
    for (const [c, lib] of Object.entries(CHAMPS))
      if ((v[c] || '') !== (r[c] || '')) quoi.push(`${lib} : « ${v[c] || '—'} » → « ${r[c] || '—'} »`);
    const dL = r.L - v.L;
    if (Math.abs(dL) > SEUIL_LONG_M && Math.abs(dL) > SEUIL_LONG * v.L) quoi.push(`longueur : ${v.L} m → ${r.L} m`);
    const bouge = Math.max(dist(v.a, r.a), dist(v.b, r.b));
    if (bouge > SEUIL_BOUT) quoi.push(`tracé déplacé (jusqu'à ${Math.round(bouge * 10)} m à une extrémité)`);
    if (quoi.length) modifs.push([id, r, quoi]);
  }
  for (const [id, v] of Object.entries(avant)) if (!apres[id]) retraits.push([id, v]);
  return { ajouts, retraits, modifs };
}

/* ---------- Lien avec data.json ---------- */
// noms de data.json, sans accents ni préfixe de type (« TCD10 des Boisses » -> « des boisses »)
function nomsData() {
  const D = JSON.parse(readFileSync(join(ROOT, 'data.json'), 'utf8'));
  const sansType = n => cle(n).replace(/^(tsd|tsf|tcd|tc|tph|tk|tapis|funi|telesiege|teleski|telecabine)\w*\s+/, '');
  return {
    piste: new Set(D.pistes.filter(p => p.n).map(p => cle(p.n))),
    remontée: new Set(D.lifts.map(l => sansType(l.n))),
    sansType
  };
}
function dansData(r, ND) {
  if (!r.n) return false;
  const k = r.k === 'piste' ? cle(r.n) : ND.sansType(r.n);
  const set = ND[r.k];
  if (set.has(k)) return true;
  for (const x of set) if (k.length > 3 && (x.includes(k) || k.includes(x))) return true;
  return false;
}

/* ---------- Rapport ---------- */
const lienOSM = id =>
  `[${id}](https://www.openstreetmap.org/${{ w: 'way', r: 'relation', n: 'node' }[id[0]]}/${id.slice(1)})`;
const libelle = r => `${r.k} **${r.n || '(sans nom)'}**` + (r.d ? ` (${r.d})` : '') + (r.t ? ` (${r.t})` : '');

export function rapport({ ajouts, retraits, modifs }, ND, source) {
  const total = ajouts.length + retraits.length + modifs.length;
  const L = [`# Veille OSM du ${new Date().toISOString().slice(0, 10)}`, '', `Source : ${source}.`, ''];
  if (!total) return L.concat('Aucun changement depuis la dernière veille.').join('\n') + '\n';
  const marque = r => (dansData(r, ND) ? ' — **dans data.json**' : '');
  const touche = [...ajouts, ...retraits, ...modifs].filter(([, r]) => dansData(r, ND)).length;
  L.push(`${total} changement(s), dont ${touche} touchant une piste ou une remontée de data.json.`, '');
  if (modifs.length) {
    L.push(`## Modifiés (${modifs.length})`, '');
    for (const [id, r, quoi] of modifs)
      L.push(`- ${libelle(r)} ${lienOSM(id)}${marque(r)}`, ...quoi.map(q => `  - ${q}`));
    L.push('');
  }
  if (ajouts.length) {
    L.push(`## Nouveaux dans OSM (${ajouts.length})`, '');
    for (const [id, r] of ajouts) L.push(`- ${libelle(r)}, ${r.L} m ${lienOSM(id)}${marque(r)}`);
    L.push('');
  }
  if (retraits.length) {
    L.push(`## Retirés d'OSM (${retraits.length})`, '');
    for (const [id, r] of retraits) L.push(`- ${libelle(r)}, ${r.L} m ${lienOSM(id)}${marque(r)}`);
    L.push('');
  }
  L.push(
    'Ces changements viennent des contributeurs OSM : à vérifier avec le plan officiel avant de toucher à',
    '`data.json` (une piste retirée peut être un simple découpage en plusieurs tronçons).'
  );
  return L.join('\n') + '\n';
}

// une ligne par élément : les différences d'une veille à l'autre restent lisibles dans git
const ecrireRef = ph =>
  '{\n' +
  Object.entries(ph)
    .map(([id, r]) => `${JSON.stringify(id)}: ${JSON.stringify(r)}`)
    .join(',\n') +
  '\n}\n';

/* ---------- Programme ---------- */
async function main() {
  const args = process.argv.slice(2);
  const opt = n => {
    const i = args.indexOf(n);
    return i < 0 ? null : args[i + 1];
  };
  let osm, source;
  if (opt('--entree')) {
    osm = JSON.parse(readFileSync(opt('--entree'), 'utf8'));
    source = opt('--entree');
  } else {
    try {
      const { d, url } = await telecharger();
      osm = d;
      source = `${new URL(url).host}, données OSM du ${d.osm3s?.timestamp_osm_base || '?'}`;
    } catch (e) {
      console.error(e.message);
      process.exit(e.injoignable ? 2 : 1);
    }
  }
  const apres = photo(osm);
  const premiere = !existsSync(REF);
  const avant = premiere ? {} : JSON.parse(readFileSync(REF, 'utf8'));
  let txt;
  if (premiere)
    txt =
      `# Veille OSM : référence initiale\n\nSource : ${source}.\n\n` +
      `Première photo d'OSM : ${Object.values(apres).filter(r => r.k === 'piste').length} pistes et ` +
      `${Object.values(apres).filter(r => r.k === 'remontée').length} remontées. Les prochaines veilles ` +
      `signaleront ce qui change par rapport à elle.\n`;
  else txt = rapport(comparer(avant, apres), nomsData(), source);
  process.stdout.write(txt);
  if (opt('--rapport')) writeFileSync(opt('--rapport'), txt);
  if (args.includes('--maj')) {
    mkdirSync(dirname(REF), { recursive: true });
    writeFileSync(REF, ecrireRef(apres));
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
