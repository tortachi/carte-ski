#!/usr/bin/env node
/*
 * État du domaine (remontées, pistes, enneigement) d'après les bulletins Lumiplan de Val d'Isère et de Tignes,
 * rapproché des remontées et pistes de la carte (identifiants de data.json).
 *
 * Lancé par la tâche GitHub « État des pistes » (.github/workflows/etat-pistes.yml), qui publie le résultat sur
 * la branche « etat ». Le téléphone ne peut pas lire Lumiplan lui-même : le site n'autorise pas les autres sites
 * à lire ses pages (pas d'en-tête CORS).
 *
 *   node tools/etat/lumiplan.mjs                      télécharge les deux bulletins, écrit tools/etat/sortie/etat.json
 *   node tools/etat/lumiplan.mjs --sortie f.json      écrit ailleurs
 *   node tools/etat/lumiplan.mjs --html vdi.html,tig.html   lit des pages déjà téléchargées (même ordre que STATIONS)
 *   node tools/etat/lumiplan.mjs --verifier           échoue si une remontée ou une piste n'est pas rapprochée
 *
 * Données : © Lumiplan et les stations, lues pour un usage personnel. La page peut changer de format sans
 * prévenir : le script échoue alors (aucune remontée lue) au lieu de publier un état vide.
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ICI = dirname(fileURLToPath(import.meta.url));
const RACINE = join(ICI, '..', '..');
export const STATIONS = [
  ['vdi', 'val-d-isere'],
  ['tig', 'tignes']
];
const URL_BULLETIN = s => `https://bulletinv3.lumiplan.pro/bulletin.php?station=${s}&lang=fr&isSoir=false`;

// Types Lumiplan : remontées, pistes de ski alpin (avec leur couleur) ; le reste (fond, piétons, luge…) est gardé
// dans le fichier mais n'a pas d'équivalent sur la carte.
const REMONTEES = new Set([
  'FUNICULAR',
  'TRAM',
  'GONDOLA',
  'DETACHABLE_CHAIRLIFT',
  'CHAIRLIFT',
  'SURFACE_LIFT',
  'MAGIC_CARPET',
  'ROPE_TOW'
]);
const COULEUR = { GREEN: 'v', BLUE: 'b', RED: 'r', BLACK: 'n' };
// états d'ouverture : o ouverte, f fermée, p prévue (ouvrira dans la journée), r retardée, a en attente,
// h hors période (fermée pour la saison ou pas encore ouverte)
const ETAT = {
  opened: 'o',
  closed: 'f',
  scheduled: 'p',
  delayed: 'r',
  on_hold: 'a',
  out_period: 'h'
};

const texte = s =>
  s
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, ' ')
    .trim();

// Lecture d'une page de bulletin
export function lireBulletin(html) {
  const maj = /Mis à jour le (\d\d)\/(\d\d)\/(\d{4}) à (\d\d):(\d\d)/.exec(html);
  const neige = [
    ...html.matchAll(/<h2 class="bloc_title_text">([^<]*)<\/h2><h2>-\s*(\d+)\s*m<\/h2>([\s\S]*?)avalanche_image/g)
  ].map(m => {
    const t = m[3];
    const cm = /<span class="text">\s*(\d+)\s*cm/.exec(t),
      q = /<span class="subtext">([^<]*)</.exec(t),
      av = /avalanche_score"><span class="bold">(\d)</.exec(t);
    return { n: texte(m[1]), alt: +m[2], cm: cm ? +cm[1] : null, q: q ? texte(q[1]) : '', av: av ? +av[1] : null };
  });
  // éléments, avec le secteur (titre h2) qui les précède
  const titres = [...html.matchAll(/<h2 class="bloc_title_text">([^<]*)<\/h2>/g)].map(m => [m.index, texte(m[1])]);
  const el = [];
  const re =
    /<img src="image\/type\/([A-Z_]+)\.svg" class="img_type"[\s\S]*?<span class="nom">([^<]*)<\/span>([\s\S]*?)<div class="picto">([\s\S]*?)<\/div><\/div>/g;
  for (const m of html.matchAll(re)) {
    const [, type, nom, milieu, picto] = m;
    const h = [...milieu.matchAll(/<span>\s*(\d\d:\d\d)\s*<\/span>/g)].map(x => x[1]);
    const e = /image\/etats\/lp_runway_trail_([a-z_]+)\.svg/.exec(picto),
      d = /image\/damage\/([a-z_]+)\.svg/.exec(picto);
    const sect = titres.filter(t => t[0] < m.index).pop();
    const coul = /^DOWNHILL_SKIING_([A-Z]+)$/.exec(type);
    el.push({
      type,
      k: REMONTEES.has(type) ? 'l' : coul ? 'p' : 'x',
      c: coul ? COULEUR[coul[1]] || null : null,
      n: texte(nom),
      sect: sect ? sect[1] : '',
      st: e ? ETAT[e[1]] || e[1] : null,
      h: h.length >= 2 ? [h[0], h[1]] : null,
      dam: d ? (d[1] === 'groomed' ? 1 : d[1] === 'not_groomed' ? 0 : null) : null
    });
  }
  return { maj: maj ? `${maj[3]}-${maj[2]}-${maj[1]}T${maj[4]}:${maj[5]}` : null, neige, el };
}

// ---------- Rapprochement avec la carte ----------
const sansAccent = s =>
  String(s)
    .toLowerCase()
    .replace(/œ/g, 'oe')
    .replace(/æ/g, 'ae')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
// « TSD DE LA VANOISE » → « vanoise », « TSD6 Bollin » → « bollin », « Piste Henri » → « henri »
const PREFIXE =
  /^(tsd|tsf|tcd|tc|ts|tkd|tke|tk|tph|tp|tpb|tapis|fil neige|funiculaire|funi|telesiege|telecabine|teleski|telepherique|piste)\d*\s+/;
const ARTICLES = new Set(['de', 'la', 'le', 'les', 'du', 'des', 'd', 'l']);
export function cle(s) {
  let t = sansAccent(s)
    .replace(/[’'`]/g, ' ')
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  for (let i = 0; i < 3 && PREFIXE.test(t + ' '); i++) t = (t + ' ').replace(PREFIXE, '').trim();
  return t
    .split(' ')
    .filter(w => w && !ARTICLES.has(w) && w !== 'express') // « Bellevarde Express » = « TSD BELLEVARDE »
    .join('');
}
const sansPluriel = k => k.replace(/s$/, '');
// « DIEBOLD Bas », « OK haut » : une partie d'une piste que la carte ne découpe pas de la même façon
const PARTIE = /\s+(bas|haut|sup|inf|sup[ée]rieure?|inf[ée]rieure?)$/i;

// côté de la carte (même règle que les défis « Noires de Val / de Tignes », js/11-carnet.js)
const cote = s => {
  let x = 0,
    n = 0;
  for (let i = 0; i < s.length; i += 2) {
    x += s[i];
    n++;
  }
  return x / n > 770 ? 'vdi' : 'tig';
};

export function indexCarte(data) {
  const L = new Map(),
    P = new Map();
  const ajoute = (M, k, v) => (M.has(k) ? M.get(k).push(v) : M.set(k, [v]));
  // chaque nom est rangé tel quel et sans « s » final (« Asters » = « ASTER ») ; un nom vide n'est jamais rangé
  const range = (M, n, v) => {
    const k = cle(n.replace(PARTIE, ''));
    if (!k) return;
    ajoute(M, k, v);
    if (sansPluriel(k) !== k) ajoute(M, sansPluriel(k), v);
  };
  for (const l of data.lifts) if (l.n) range(L, l.n, { id: l.id, cote: cote(l.s) });
  for (const p of data.pistes) if (p.n) range(P, p.n, { id: p.id, c: p.c, cote: cote(p.s.flat()) });
  return { L, P, ids: new Set([...data.lifts.map(l => l.id), ...data.pistes.map(p => p.id)]) };
}

// identifiants de la carte pour un élément du bulletin ; null = pas trouvé ; [] = sans équivalent (voulu)
export function rapprocher(e, station, idx, corr) {
  const man = corr[station] && corr[station][e.n];
  if (man !== undefined) return man;
  if (e.k === 'x') return [];
  const M = e.k === 'l' ? idx.L : idx.P;
  const k0 = cle(e.n.replace(PARTIE, ''));
  for (const k of [k0, sansPluriel(k0)]) {
    let c = k && M.get(k);
    if (!c) continue;
    // une piste doit avoir la même couleur (une noire du bulletin peut être une naturide sur la carte) :
    // « FACE » noire à Val d'Isère n'est pas la Face rouge de Tignes
    if (e.k === 'p' && e.c) c = c.filter(x => x.c === e.c || (e.c === 'n' && x.c === 'f'));
    if (!c.length) continue;
    // même nom des deux côtés (« Lanches », « Mont Blanc ») : celui de la station du bulletin
    const ici = c.filter(x => x.cote === station);
    if (ici.length) c = ici;
    return c.map(x => x.id);
  }
  return null;
}

export function construireEtat(pages, data, corr) {
  const idx = indexCarte(data);
  const out = { t: new Date().toISOString(), src: 'Lumiplan', st: {}, el: [], manque: [] };
  for (const [station, B] of pages) {
    if (!B.el.some(e => e.k === 'l')) throw new Error(`${station} : aucune remontée lue (format de la page changé ?)`);
    out.st[station] = { maj: B.maj, neige: B.neige };
    for (const e of B.el) {
      const ids = rapprocher(e, station, idx, corr);
      const inconnus = (ids || []).filter(id => !idx.ids.has(id));
      if (inconnus.length) throw new Error(`correspondance.json : identifiant inconnu ${inconnus.join(', ')}`);
      if (ids === null && e.k !== 'x') out.manque.push(`${station} · ${e.k === 'l' ? 'remontée' : 'piste'} · ${e.n}`);
      out.el.push({
        s: station,
        n: e.n,
        k: e.k,
        ...(e.c ? { c: e.c } : {}),
        sect: e.sect,
        st: e.st,
        ...(e.h ? { h: e.h } : {}),
        ...(e.dam !== null ? { dam: e.dam } : {}),
        ids: ids || []
      });
    }
  }
  return out;
}

// ---------- Ligne de commande ----------
async function telecharger(url) {
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(url, {
        headers: { 'User-Agent': 'carte-ski-etat/1.0' },
        signal: AbortSignal.timeout(30000)
      });
      if (r.ok) return await r.text();
      throw new Error('HTTP ' + r.status);
    } catch (e) {
      if (i === 2) throw e;
      await new Promise(ok => setTimeout(ok, 5000 * (i + 1)));
    }
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const arg = n => {
    const i = process.argv.indexOf(n);
    return i > 0 ? process.argv[i + 1] : null;
  };
  const fichiers = arg('--html') ? arg('--html').split(',') : null;
  const pages = [];
  for (const [i, [court, nom]] of STATIONS.entries()) {
    const html = fichiers ? readFileSync(fichiers[i], 'utf8') : await telecharger(URL_BULLETIN(nom));
    pages.push([court, lireBulletin(html)]);
  }
  const data = JSON.parse(readFileSync(join(RACINE, 'data.json'), 'utf8')),
    corr = JSON.parse(readFileSync(join(ICI, 'correspondance.json'), 'utf8'));
  const E = construireEtat(pages, data, corr);
  const sortie = arg('--sortie') || join(ICI, 'sortie', 'etat.json');
  mkdirSync(dirname(sortie), { recursive: true });
  writeFileSync(sortie, JSON.stringify(E));
  const n = k => E.el.filter(e => e.k === k).length,
    r = k => E.el.filter(e => e.k === k && e.ids.length).length;
  console.log(
    `${sortie} : ${n('l')} remontées (${r('l')} sur la carte), ${n('p')} pistes (${r('p')} sur la carte), ${n('x')} autres`
  );
  if (E.manque.length) {
    console.log('Non rapprochés (à ajouter dans tools/etat/correspondance.json) :\n  ' + E.manque.join('\n  '));
    if (process.argv.includes('--verifier')) process.exit(1);
  }
}
