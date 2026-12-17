/*
 * Bulletin officiel d'ouverture de Tignes et de Val d'Isère (Lumiplan), le même que celui des pages
 * « ouvertures en temps réel » de tignes.net, de valdisere.com et de l'appli lumiplay. Deux usages :
 *
 *   npm run horaires                 réécrit les horaires de chaque remontée (SAISON.horaires, js/base/saison.js)
 *   npm run horaires -- --verifier   compare seulement avec js/base/saison.js (rien n'est écrit)
 *   npm run horaires -- --etat F     écrit l'état du jour (ouvert, fermé, damé…) dans le fichier F, au format lu
 *                                    par l'appli (js/logique/etat-direct.js) ; saison.js n'est pas touché.
 *                                    Lancé toutes les 15 minutes par .github/workflows/etat-direct.yml.
 *   … --entree D                     lit tignes.html et val-d-isere.html déjà téléchargés dans le dossier D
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
import { corrigerAvecPlan } from '../js/base/plan-officiel.js';
import { SAISON } from '../js/base/saison.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const FICHIER_SAISON = join(ROOT, 'js', 'base', 'saison.js');
export const STATIONS = ['tignes', 'val-d-isere'];
const adresse = s => `https://bulletinv3.lumiplan.pro/bulletin.php?station=${s}&region=alpes&pays=france&lang=fr`;
// pictogrammes des remontées dans le bulletin
const TYPES_REMONTEE = /^(FUNICULAR|TRAM|GONDOLA|DETACHABLE_CHAIRLIFT|CHAIRLIFT|SURFACE_LIFT|MAGIC_CARPET|ROPE_TOW)$/;
// pistes de ski alpin, avec leur couleur
const COULEURS = { GREEN: 'v', BLUE: 'b', RED: 'r', BLACK: 'n' };
// états du bulletin (pictogramme lp_runway_trail_…) → lettre de l'état dans l'appli (voir js/logique/etat-direct.js)
const ETATS = { opened: 'o', closed: 'f', scheduled: 'p', delayed: 'r', on_hold: 's', out_period: 'h' };

/**
 * Remontées et pistes d'un bulletin : [{ station, secteur, sorte, nom, couleur, ouverture, fermeture, etat, damee }]
 * (sorte : 'r' remontée, 'p' piste ; les itinéraires, snowparks, chemins piétons… sont laissés de côté).
 */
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
    /<h2 class="[^"]*">([^<]*)<\/h2>|<div class="POI_info">([\s\S]*?)<\/div><\/div><\/div><div class="picto">([\s\S]*?)<\/div><\/div>/g;
  for (const m of texte.matchAll(motif)) {
    if (m[1] !== undefined) {
      secteur = decode(m[1]);
      continue;
    }
    const type = /image\/type\/([A-Z_]+)\.svg/.exec(m[2])?.[1] || '';
    const nom = /class="nom">([^<]*)</.exec(m[2])?.[1];
    const heures = m[2].match(/\d\d:\d\d/g) || [];
    const couleur = COULEURS[/^DOWNHILL_SKIING_([A-Z]+)$/.exec(type)?.[1] || ''];
    const sorte = TYPES_REMONTEE.test(type) ? 'r' : couleur ? 'p' : '';
    if (!sorte || !nom || heures.length < 2) continue;
    out.push({
      station,
      secteur,
      sorte,
      nom: decode(nom),
      couleur: couleur || '',
      ouverture: heures[0],
      fermeture: heures[1],
      etat: ETATS[/lp_runway_trail_([a-z_]+)\.svg/.exec(m[3] || '')?.[1] || ''] || '',
      damee: /image\/damage\/groomed\.svg/.test(m[3] || '')
    });
  }
  return out;
}
// « Mis à jour le 17/12/2026 à 20:29 » → « 2026-12-17 20:29 »
export function dateDuBulletin(texte) {
  const m = /Mis à jour le (\d\d)\/(\d\d)\/(\d{4}) à (\d\d:\d\d)/.exec(texte);
  return m ? `${m[3]}-${m[2]}-${m[1]} ${m[4]}` : '';
}

// nom simplifié, pour rapprocher « TSD  DES TUFS » de « Tufs » ou « TKD1 Col du Palet » de « TK DU COL DU PALET »
export const simplifier = n =>
  cle(n)
    .replace(/[’']/g, ' ')
    .replace(/^(tsd\d*|tsf\d*|ts|tcd\d*|tc|tkd\d*|tke\d*|tk|tph\d*|tp|tapis|fil neige)\s+/, '')
    .replace(/\b(de|la|le|des|du|d|l|express)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
// remontées du bulletin qu'on ne peut pas rapprocher automatiquement : station:nom simplifié → remontées de data.json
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
// pistes du bulletin dont le nom diffère de celui de l'appli (après corrections du plan) : nom du bulletin → nom
const NOMS_PISTES = {
  aster: 'asters',
  beauplan: 'beau plan',
  'boiu /animaux super heros': 'boiu',
  'envers campanules': 'envers de campanules',
  epilobe: 'epilobes',
  'les almes': 'almes',
  'le mur': 'mur',
  oeillet: 'œillet',
  pavots: 'pavot',
  'perce neige': 'perce-neige',
  'piste aiguille percee': 'aiguille percee',
  'piste du centre': 'centre',
  'piste henri': 'henri',
  pisaillas: 'pissaillas',
  'table orientation': "table d'orientation",
  'trav des arses': 'traversee des arses'
};
const nomPiste = n => {
  const k = cle(n).replace(/\.+$/, '').replace(/\./g, ' ').replace(/\s+/g, ' ').trim();
  return NOMS_PISTES[k] || k;
};

/** Rapproche les remontées du bulletin de celles de data.json : Map(élément du bulletin → clés), inconnues */
export function rapprocher(bulletin, remontees) {
  const parNom = new Map();
  for (const l of remontees) {
    const s = simplifier(l.n);
    parNom.set(s, [...(parNom.get(s) || []), cle(l.n)]);
  }
  const cibles = new Map(),
    inconnues = [];
  for (const b of bulletin) {
    if (b.sorte !== 'r' || /PIETON/i.test(b.secteur)) continue; // horaires piétons d'une remontée déjà listée
    const c = CORRESPONDANCES[`${b.station}:${simplifier(b.nom)}`] ?? parNom.get(simplifier(b.nom));
    if (!c) inconnues.push(`${b.station} : ${b.nom}`);
    else cibles.set(b, c);
  }
  return { cibles, inconnues };
}
/** Horaires de chaque remontée : { clé : [ouverture, fermeture] } */
export function horairesDu(bulletin, remontees) {
  const { cibles, inconnues } = rapprocher(bulletin, remontees);
  const horaires = {};
  for (const [b, c] of cibles) for (const k of c) horaires[k] = [b.ouverture, b.fermeture];
  return { horaires, inconnues };
}
/** Pistes du bulletin → identifiants des pistes de l'appli (même nom, couleur compatible) ; pistes corrigées par le plan */
export function rapprocherPistes(bulletin, pistes) {
  const parNom = new Map();
  for (const p of pistes) if (p.n) parNom.set(cle(p.n), [...(parNom.get(cle(p.n)) || []), p]);
  const cibles = new Map(),
    inconnues = [];
  for (const b of bulletin) {
    if (b.sorte !== 'p') continue;
    // une noire du bulletin peut être une naturide de l'appli (noire non damée)
    const ps = (parNom.get(nomPiste(b.nom)) || []).filter(p => p.c === b.couleur || (b.couleur === 'n' && p.c === 'f'));
    if (!ps.length) inconnues.push(`${b.station} : ${b.nom}`);
    else
      cibles.set(
        b,
        ps.map(p => p.id)
      );
  }
  return { cibles, inconnues };
}

/**
 * État du jour au format lu par l'appli :
 * { v: 1, lu: date ISO de lecture, maj: { station: 'AAAA-MM-JJ HH:MM' },
 *   r: { clé de remontée: [état, ouverture, fermeture, station] }, p: { id de piste: [état, damée 0/1, station] } }
 */
export function etatDirect(textes, D, lu = new Date()) {
  const pistes = structuredClone(D.pistes),
    remontees = structuredClone(D.lifts);
  corrigerAvecPlan(pistes, remontees, []);
  const bulletin = STATIONS.flatMap(s => lireBulletin(textes[s], s));
  const r = rapprocher(bulletin, remontees),
    p = rapprocherPistes(bulletin, pistes);
  const E = { v: 1, lu: lu.toISOString(), maj: {}, r: {}, p: {} };
  for (const s of STATIONS) E.maj[s] = dateDuBulletin(textes[s]);
  for (const [b, c] of r.cibles) for (const k of c) E.r[k] = [b.etat, b.ouverture, b.fermeture, b.station];
  for (const [b, ids] of p.cibles) for (const id of ids) E.p[id] = [b.etat, b.damee ? 1 : 0, b.station];
  return { E, inconnues: [...r.inconnues, ...p.inconnues] };
}

// bloc « horaires » de saison.js, entre les commentaires horaires:debut et horaires:fin
const DEBUT = '// horaires:debut',
  FIN = '// horaires:fin';
export function ecrireBloc(source, horaires, jour) {
  const i = source.indexOf(DEBUT),
    j = source.indexOf(FIN);
  if (i < 0 || j < i) throw new Error(`repères « ${DEBUT} » et « ${FIN} » introuvables dans saison.js`);
  const cleJs = k => (/^([a-z_$][\w$]*|[1-9]\d*)$/i.test(k) ? k : `'${k.replace(/'/g, "\\'")}'`);
  const lignes = Object.keys(horaires)
    .sort((a, b) => a.localeCompare(b, 'fr'))
    .map(k => `    ${cleJs(k)}: ['${horaires[k][0]}', '${horaires[k][1]}']`);
  const bloc =
    `${DEBUT}\n` +
    `  // Bulletin du ${jour}. Une remontée absente d'ici suit « ouverture » et « fermeture » (ou « liaisons »).\n` +
    `  horaires: {\n${lignes.join(',\n')}\n  },\n  `;
  return source.slice(0, i) + bloc + source.slice(j);
}

async function lire(station, dossier) {
  if (dossier) return readFileSync(join(dossier, `${station}.html`), 'utf8');
  const r = await fetch(adresse(station), { signal: AbortSignal.timeout(60000) });
  if (!r.ok) throw new Error(`${station} : HTTP ${r.status}`);
  return r.text();
}

async function principal(args) {
  const option = o => (args.includes(o) ? args[args.indexOf(o) + 1] : null);
  const verifier = args.includes('--verifier'),
    dossier = option('--entree'),
    sortieEtat = option('--etat');
  const D = JSON.parse(readFileSync(join(ROOT, 'data.json'), 'utf8'));
  const textes = {};
  try {
    for (const s of STATIONS) {
      textes[s] = await lire(s, dossier);
      if (!lireBulletin(textes[s], s).some(b => b.sorte === 'r'))
        throw new Error(`${s} : aucune remontée lue (format du bulletin changé ?)`);
    }
  } catch (e) {
    console.error('Bulletin illisible :', e.message);
    process.exit(2);
  }
  if (sortieEtat) {
    const { E, inconnues } = etatDirect(textes, D);
    writeFileSync(sortieEtat, JSON.stringify(E));
    console.log(`État écrit (${Object.keys(E.r).length} remontées, ${Object.keys(E.p).length} tronçons de pistes).`);
    if (inconnues.length) console.log('Hors appli :', inconnues.join(', '));
    return;
  }
  const bulletin = STATIONS.flatMap(s => lireBulletin(textes[s], s));
  const jour = dateDuBulletin(textes.tignes).slice(0, 10).split('-').reverse().join('/');
  const { horaires, inconnues } = horairesDu(bulletin, D.lifts);
  const avant = SAISON.horaires || {};
  const texte = h => (h ? h.join('–') : '—');
  const diff = [...new Set([...Object.keys(avant), ...Object.keys(horaires)])]
    .filter(k => texte(avant[k]) !== texte(horaires[k]))
    .map(k => `  ${k} : ${texte(avant[k])} → ${texte(horaires[k])}`);
  console.log(`Bulletin du ${jour || '?'} : ${Object.keys(horaires).length} remontées avec leurs horaires.`);
  if (inconnues.length)
    console.log('Non rapprochées de data.json (ajouter à CORRESPONDANCES) :\n  ' + inconnues.join('\n  '));
  console.log(diff.length ? 'Changements :\n' + diff.join('\n') : 'Aucun changement.');
  if (verifier) process.exit(diff.length ? 1 : 0);
  if (diff.length) {
    writeFileSync(FICHIER_SAISON, ecrireBloc(readFileSync(FICHIER_SAISON, 'utf8'), horaires, jour));
    console.log('js/base/saison.js mis à jour : npm run format, npm run sw, npm test.');
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await principal(process.argv.slice(2));
