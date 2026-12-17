/*
 * Heures de fermeture de chaque remontée, lues dans le bulletin officiel d'ouverture (Lumiplan), le même que
 * celui des pages « ouvertures en temps réel » de tignes.net, de valdisere.com et de l'appli lumiplay.
 *
 *   npm run horaires                 lit les deux bulletins et réécrit « fermetures » dans js/base/saison.js
 *   npm run horaires -- --verifier   compare seulement avec js/base/saison.js (rien n'est écrit)
 *   npm run horaires -- --entree D   lit tignes.html et val-d-isere.html déjà téléchargés dans le dossier D
 *
 * Les horaires changent pendant l'hiver (plus tard en mars qu'en décembre) : relancer peu avant le séjour,
 * puis npm run format, npm run sw et npm test.
 * Dans les sessions cloud de Claude, lancer avec NODE_USE_ENV_PROXY=1 (le fetch de Node passe alors par le proxy).
 * Code de sortie : 0 = fait, 1 = différences trouvées avec --verifier, 2 = bulletin injoignable ou illisible.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cle } from '../js/base/outils.js';
import { SAISON } from '../js/base/saison.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const FICHIER_SAISON = join(ROOT, 'js', 'base', 'saison.js');
const STATIONS = ['tignes', 'val-d-isere'];
const adresse = s => `https://bulletinv3.lumiplan.pro/bulletin.php?station=${s}&region=alpes&pays=france&lang=fr`;
// pictogrammes des remontées dans le bulletin (les autres sont des pistes, itinéraires, snowparks…)
const TYPES_REMONTEE = /^(FUNICULAR|TRAM|GONDOLA|DETACHABLE_CHAIRLIFT|CHAIRLIFT|SURFACE_LIFT|MAGIC_CARPET|ROPE_TOW)$/;

/** Remontées d'un bulletin : [{ station, secteur, nom, ouverture, fermeture }] */
export function lireBulletin(texte, station) {
  const decode = s =>
    s
      .replace(/&#0*39;|&apos;/g, "'")
      .replace(/&amp;/g, '&')
      .replace(/&quot;/g, '"')
      .trim();
  const out = [];
  let secteur = '';
  const motif =
    /<h2 class="[^"]*">([^<]*)<\/h2>|<div class="POI_info">([\s\S]*?)<\/div><\/div><\/div><div class="picto">/g;
  for (const m of texte.matchAll(motif)) {
    if (m[1] !== undefined) {
      secteur = decode(m[1]);
      continue;
    }
    const type = /image\/type\/([A-Z_]+)\.svg/.exec(m[2])?.[1] || '';
    const nom = /class="nom">([^<]*)</.exec(m[2])?.[1];
    const heures = m[2].match(/\d\d:\d\d/g) || [];
    if (!TYPES_REMONTEE.test(type) || !nom || heures.length < 2) continue;
    out.push({ station, secteur, nom: decode(nom), ouverture: heures[0], fermeture: heures[1] });
  }
  return out;
}

// nom simplifié, pour rapprocher « TSD  DES TUFS » de « Tufs » ou « TKD1 Col du Palet » de « TK DU COL DU PALET »
export const simplifier = n =>
  cle(n)
    .replace(/[’']/g, ' ')
    .replace(/^(tsd\d*|tsf\d*|ts|tcd\d*|tc|tkd\d*|tke\d*|tk|tph\d*|tp|tapis|fil neige)\s+/, '')
    .replace(/\b(de|la|le|des|du|d|l|express)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
// noms du bulletin qu'on ne peut pas rapprocher automatiquement : station:nom simplifié → remontées de data.json
const CORRESPONDANCES = {
  'tignes:funiculaire': ['perce-neige'],
  'tignes:claret': ['val claret'],
  'tignes:parei': ['tke grande parei'],
  'tignes:balme 1 & 2': [], // tapis du Palet, absents de data.json
  'val-d-isere:lanches': ['lanche'], // téléski du village (les Lanches de Tignes sont un télésiège)
  'val-d-isere:fontaine froide': ['ts fontaine'],
  'val-d-isere:vallon': ["vallon de l'iseran"],
  'val-d-isere:signal': ['signal 1', 'signal 2'],
  'val-d-isere:savonette': ['savonnette 1', 'savonnette 2'],
  'val-d-isere:snowpark': ['snow park', 'slalom'],
  'val-d-isere:montets': ['montet'],
  'val-d-isere:pim pam': ['pim', 'pam']
};

/** Rapproche les remontées du bulletin de celles de data.json : { fermetures, inconnues } */
export function rapprocher(bulletin, remontees) {
  const parNom = new Map();
  for (const l of remontees) {
    const s = simplifier(l.n);
    parNom.set(s, [...(parNom.get(s) || []), cle(l.n)]);
  }
  const fermetures = {},
    inconnues = [];
  for (const b of bulletin) {
    if (/PIETON/i.test(b.secteur)) continue; // horaires piétons, plus courts, d'une remontée déjà listée
    const k = `${b.station}:${simplifier(b.nom)}`;
    const cibles = CORRESPONDANCES[k] ?? parNom.get(simplifier(b.nom));
    if (!cibles) inconnues.push(`${b.station} : ${b.nom}`);
    else for (const c of cibles) fermetures[c] = b.fermeture;
  }
  return { fermetures, inconnues };
}

// bloc « fermetures » de saison.js, entre les commentaires horaires:debut et horaires:fin
const DEBUT = '// horaires:debut',
  FIN = '// horaires:fin';
export function ecrireBloc(source, fermetures, jour) {
  const i = source.indexOf(DEBUT),
    j = source.indexOf(FIN);
  if (i < 0 || j < i) throw new Error(`repères « ${DEBUT} » et « ${FIN} » introuvables dans saison.js`);
  const cleJs = k => (/^[a-z_$][\w$]*$/i.test(k) ? k : `'${k.replace(/'/g, "\\'")}'`);
  const lignes = Object.keys(fermetures)
    .sort((a, b) => a.localeCompare(b, 'fr'))
    .map(k => `    ${cleJs(k)}: '${fermetures[k]}'`);
  const bloc =
    `${DEBUT}\n` +
    `  // Bulletin du ${jour}. Une remontée absente d'ici ferme à « fermeture » (ou « liaisons »).\n` +
    `  fermetures: {\n${lignes.join(',\n')}\n  },\n  `;
  return source.slice(0, i) + bloc + source.slice(j);
}

async function lire(station, dossier) {
  if (dossier) return readFileSync(join(dossier, `${station}.html`), 'utf8');
  const r = await fetch(adresse(station), { signal: AbortSignal.timeout(60000) });
  if (!r.ok) throw new Error(`${station} : HTTP ${r.status}`);
  return r.text();
}

async function principal(args) {
  const verifier = args.includes('--verifier');
  const iEntree = args.indexOf('--entree');
  const dossier = iEntree >= 0 ? args[iEntree + 1] : null;
  const D = JSON.parse(readFileSync(join(ROOT, 'data.json'), 'utf8'));
  let bulletin = [],
    jour = '';
  try {
    for (const s of STATIONS) {
      const t = await lire(s, dossier);
      jour ||= /Mis à jour le (\d\d\/\d\d\/\d{4})/.exec(t)?.[1] || '';
      const b = lireBulletin(t, s);
      if (!b.length) throw new Error(`${s} : aucune remontée lue (format du bulletin changé ?)`);
      bulletin = bulletin.concat(b);
    }
  } catch (e) {
    console.error('Bulletin illisible :', e.message);
    process.exit(2);
  }
  const { fermetures, inconnues } = rapprocher(bulletin, D.lifts);
  const avant = SAISON.fermetures || {};
  const diff = [...new Set([...Object.keys(avant), ...Object.keys(fermetures)])]
    .filter(k => avant[k] !== fermetures[k])
    .map(k => `  ${k} : ${avant[k] || '—'} → ${fermetures[k] || '—'}`);
  console.log(
    `${bulletin.length} remontées lues (bulletin du ${jour || '?'}), ${Object.keys(fermetures).length} horaires.`
  );
  if (inconnues.length)
    console.log('Non rapprochées de data.json (ajouter à CORRESPONDANCES) :\n  ' + inconnues.join('\n  '));
  console.log(diff.length ? 'Changements :\n' + diff.join('\n') : 'Aucun changement.');
  if (verifier) process.exit(diff.length ? 1 : 0);
  if (diff.length) {
    writeFileSync(FICHIER_SAISON, ecrireBloc(readFileSync(FICHIER_SAISON, 'utf8'), fermetures, jour));
    console.log('js/base/saison.js mis à jour : npm run format, npm run sw, npm test.');
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await principal(process.argv.slice(2));
