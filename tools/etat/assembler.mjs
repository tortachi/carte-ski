// Fabrique etat/remontees.json, l'état des remontées publié pour l'appli (format décrit dans
// js/logique/ouvertures.js), à partir des bulletins des stations. Lancé par l'automatisation
// .github/workflows/etat-remontees.yml toutes les 20 minutes pendant la saison.
//
//   node tools/etat/assembler.mjs [--sortie fichier] [--exemple]
//
// --exemple : lit tools/etat/exemples/ au lieu du réseau (essais et tests).
// Code de sortie : 0 fichier écrit ; 3 aucune source lisible (rien d'écrit : l'ancien fichier reste en ligne,
// il vieillit et l'appli revient d'elle-même aux heures habituelles) ; 1 erreur.
//
// Le fichier est entièrement reconstruit : identifiants de data.json, codes d'état et heures HH:MM, rien
// d'autre. Il est vérifié avec la même fonction que sur le téléphone (validerEtat) avant d'être écrit.
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validerEtat } from '../../js/logique/ouvertures.js';
import { lireBulletin, URL_LUMIPLAN } from './lumiplan.mjs';

const ICI = dirname(fileURLToPath(import.meta.url)),
  RACINE = join(ICI, '..', '..');
// délai maximal par source, et taille maximale d'une page lue
const DELAI = 15000,
  TAILLE_MAX = 3e6;

/**
 * Sources d'état. Val d'Isère : pas de bulletin lisible pour l'instant (Lumiplan répond « Bulletin
 * indisponible ») ; ses remontées restent aux heures habituelles dans l'appli, avec les signalements.
 * @type {{ cle: string, url?: string, exemple?: string }[]}
 */
export const SOURCES = [
  { cle: 'tignes', url: URL_LUMIPLAN('tignes'), exemple: 'lumiplan-tignes.html' },
  { cle: 'val' }
];

// du plus permissif au plus restrictif : deux lignes pour la même remontée gardent la plus restrictive
const RANG = { o: 0, p: 1, '?': 2, r: 3, x: 4, s: 5, f: 6 };

async function lirePage(source, exemple) {
  if (exemple) return readFileSync(join(ICI, 'exemples', source.exemple), 'utf8');
  const r = await fetch(source.url, {
    signal: AbortSignal.timeout(DELAI),
    headers: { 'user-agent': 'carte-ski-etat (appli personnelle, lecture toutes les 20 min)' }
  });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const t = await r.text();
  if (t.length > TAILLE_MAX) throw new Error('page trop grosse');
  return t;
}

/**
 * Assemble le fichier à partir des pages lues. Séparé du réseau pour les tests.
 * @param {Record<string, string | Error | null>} pages clé de source → page, erreur, ou null (pas de source)
 * @param {Record<string, Record<string, string | null>>} table correspondance nom → id (tools/etat/correspondance.json)
 * @param {Date} quand
 */
// part minimale des remontées suivies qu'un bulletin doit donner pour être utilisé
export const PART_MIN = 0.5;
// même remontée lue deux fois (plusieurs lignes, plusieurs sources) : la plus prudente gagne
const fusionner = (a, n) =>
  !a
    ? n
    : {
        e: RANG[n.e] > RANG[a.e] ? n.e : a.e,
        ...((a.h || n.h) && { h: [a.h, n.h].filter(Boolean).sort().pop() }),
        ...((a.fin || n.fin) && { fin: [a.fin, n.fin].filter(Boolean).sort()[0] })
      };

export function assembler(pages, table, quand) {
  const sources = {},
    remontees = {},
    inconnus = [];
  const lu = quand.toISOString().replace(/\.\d+Z$/, 'Z');
  for (const [cle, page] of Object.entries(pages)) {
    if (page === null) {
      sources[cle] = { ok: false, erreur: 'pas de source' };
      continue;
    }
    if (page instanceof Error) {
      sources[cle] = { ok: false, erreur: String(page.message || 'erreur').slice(0, 80) };
      continue;
    }
    const lignes = lireBulletin(page);
    if (!lignes.length) {
      sources[cle] = { ok: false, erreur: 'bulletin vide ou illisible' };
      continue;
    }
    const t = table[cle] || {},
      vus = new Set(),
      lues = {};
    for (const l of lignes) {
      if (!(l.nom in t)) {
        inconnus.push(`${cle} : ${l.nom}`);
        continue;
      }
      const id = t[l.nom];
      if (!id) continue; // absente de data.json, ignorée exprès
      vus.add(id);
      lues[id] = fusionner(lues[id], { e: l.e, ...(l.h && { h: l.h }), ...(l.fin && { fin: l.fin }) });
    }
    // page changée ou tronquée : moins de la moitié des remontées suivies lues, la source est écartée
    // (sinon toutes les autres passeraient « ? » et le calcul de trajet les éviterait toutes)
    const suivies = new Set(Object.values(t).filter(Boolean));
    if (vus.size < suivies.size * PART_MIN) {
      sources[cle] = { ok: false, erreur: `bulletin incomplet (${vus.size}/${suivies.size})` };
      continue;
    }
    for (const [id, n] of Object.entries(lues)) remontees[id] = fusionner(remontees[id], n);
    // suivie par cette source mais absente du bulletin du jour : inconnue
    for (const id of suivies) if (!vus.has(id) && !remontees[id]) remontees[id] = { e: '?' };
    sources[cle] = { ok: true, lu, n: vus.size };
  }
  return { etat: { v: 1, genere: lu, sources, remontees }, inconnus };
}

async function principal() {
  const args = process.argv.slice(2),
    exemple = args.includes('--exemple'),
    i = args.indexOf('--sortie'),
    sortie = i >= 0 ? args[i + 1] : join(RACINE, 'etat', 'remontees.json');
  const table = JSON.parse(readFileSync(join(ICI, 'correspondance.json'), 'utf8'));
  const data = JSON.parse(readFileSync(join(RACINE, 'data.json'), 'utf8'));
  const ids = new Set(data.lifts.map(l => l.id));
  const pages = {};
  for (const s of SOURCES)
    pages[s.cle] = !s.url
      ? null
      : await lirePage(s, exemple).catch(e => (e instanceof Error ? e : new Error(String(e))));
  const { etat, inconnus } = assembler(pages, table, new Date());
  const resume = [
    '## État des remontées',
    ...Object.entries(etat.sources).map(
      ([k, s]) => `- ${k} : ${s.ok ? `${s.n} remontées lues` : `échec (${s.erreur})`}`
    ),
    // noms lus sur une page extérieure : affichés en code, sans caractères spéciaux du Markdown ni balises
    ...(inconnus.length
      ? [
          '',
          '### Noms absents de tools/etat/correspondance.json',
          ...inconnus.map(n => '- `' + n.replace(/[`<>\\[\]()*_|\r\n]/g, ' ') + '`')
        ]
      : [])
  ].join('\n');
  console.log(resume);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, resume + '\n');
  if (!Object.values(etat.sources).some(s => s.ok)) {
    console.log('Aucune source lisible : rien de publié.');
    process.exit(3);
  }
  const v = validerEtat(etat, ids, Date.now());
  if (!v.ok) throw new Error('fichier refusé par validerEtat : ' + v.raison);
  mkdirSync(dirname(sortie), { recursive: true });
  writeFileSync(sortie, JSON.stringify(v.etat) + '\n');
  console.log(`Écrit : ${sortie} (${Object.keys(v.etat.remontees).length} remontées)`);
}

if (process.argv[1] === fileURLToPath(import.meta.url))
  principal().catch(e => {
    console.error(e);
    process.exit(1);
  });
