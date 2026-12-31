/*
 * Télécharge l'extrait OpenStreetMap utilisé par data.mjs (pistes, remontées, sommets, points de vue,
 * restaurants, bancs, pique-niques, abris) et l'écrit dans tools/donnees/osm.json (un élément par ligne,
 * pour des différences lisibles d'une version à l'autre).
 *
 *   node tools/donnees/osm.mjs [--sortie tools/donnees/osm.json] [--serveur https://overpass-api.de/api/interpreter]
 *
 * Les serveurs Overpass publics sont souvent saturés : le script réessaie en doublant l'attente (30 s, 1 min, 2 min…)
 * et passe d'un serveur à l'autre. Données © contributeurs OpenStreetMap, licence ODbL.
 */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { BB, ICI, options } from './commun.mjs';

const b = `(${BB[2]},${BB[0]},${BB[3]},${BB[1]})`;
export const REQUETE = `[out:json][timeout:180];
(
  way["piste:type"="downhill"]${b};
  relation["piste:type"="downhill"]${b};
  way["aerialway"]${b};
  node["natural"="peak"]${b};
  node["tourism"~"viewpoint|picnic_site"]${b};
  nwr["amenity"~"restaurant|cafe|fast_food|bar|bench|shelter"]${b};
  node["leisure"="picnic_table"]${b};
);
out body;
>;
out skel qt;`;

const SERVEURS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://overpass.private.coffee/api/interpreter'
];
const dodo = ms => new Promise(r => setTimeout(r, ms));

async function telecharger(serveurs, essais = 7) {
  let attente = 30000;
  for (let e = 1; e <= essais; e++) {
    for (const url of serveurs) {
      try {
        const r = await fetch(url, {
          method: 'POST',
          headers: { 'User-Agent': 'carte-ski-data-builder/1.0', 'Content-Type': 'application/x-www-form-urlencoded' },
          body: 'data=' + encodeURIComponent(REQUETE),
          signal: AbortSignal.timeout(280000)
        });
        const t = await r.text();
        if (r.ok && t.trimStart().startsWith('{')) return JSON.parse(t);
        console.error(`${url} : ${r.status} ${t.slice(0, 80).replace(/\s+/g, ' ')}`);
      } catch (err) {
        console.error(`${url} : ${err.message}`);
      }
    }
    if (e < essais) {
      console.error(`nouvel essai dans ${attente / 1000} s`);
      await dodo(attente);
      attente *= 2;
    }
  }
  throw new Error('Overpass indisponible, réessayez plus tard');
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  const o = options({ sortie: join(ICI, 'osm.json'), serveur: '' });
  const osm = await telecharger(o.serveur ? [o.serveur] : SERVEURS);
  const tete = JSON.stringify({ version: osm.version, generator: osm.generator, osm3s: osm.osm3s }).slice(0, -1);
  writeFileSync(o.sortie, `${tete},"elements":[\n${osm.elements.map(e => JSON.stringify(e)).join(',\n')}\n]}\n`);
  console.log(`${osm.elements.length} éléments (OSM du ${osm.osm3s?.timestamp_osm_base}) → ${o.sortie}`);
}
