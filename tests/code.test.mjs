// Relecture automatique du code (ESLint) : nom de variable mal tapé ou supprimé, import oublié, code mort, etc.
// Chaque fichier de js/ est un module ES : il est relu seul, et un nom qu'il n'importe pas est signalé.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { Linter } from 'eslint';
import globals from 'globals';
import { ROOT } from './aide.mjs';

const html = readFileSync(join(ROOT, 'index.html'), 'utf8');
const main = readFileSync(join(ROOT, 'js/main.js'), 'utf8');
// imports de main.js : « import './x.js' » (chargement seul) ou « import { initialiserX } from './x.js' » (puis appelé)
const charges = [...main.matchAll(/^import (?:'\.\/([^']+\.js)'|\{[^}]*\} from '\.\/([^']+\.js)');$/gm)].map(
  m => 'js/' + (m[1] || m[2])
);
// tous les fichiers de js/, sous-dossiers compris (ex. js/logique/), relus par ESLint
const tous = dir =>
  readdirSync(join(ROOT, dir), { withFileTypes: true }).flatMap(e =>
    e.isDirectory() ? tous(`${dir}/${e.name}`) : e.name.endsWith('.js') ? [`${dir}/${e.name}`] : []
  );
const files = tous('js').filter(f => f !== 'js/main.js');

const RULES = {
  'no-undef': 'error',
  'no-unused-vars': ['error', { args: 'none', caughtErrors: 'none' }],
  'no-redeclare': 'error',
  'no-dupe-keys': 'error',
  'no-dupe-else-if': 'error',
  'no-duplicate-case': 'error',
  'no-self-assign': 'error',
  'no-self-compare': 'error',
  'no-unreachable': 'error',
  'no-unsafe-finally': 'error',
  'no-unsafe-optional-chaining': 'error',
  'no-sparse-arrays': 'error',
  'no-constant-binary-expression': 'error',
  'no-cond-assign': 'error',
  'no-fallthrough': 'error',
  'no-func-assign': 'error',
  'no-const-assign': 'error',
  'no-loss-of-precision': 'error',
  'use-isnan': 'error',
  'valid-typeof': 'error'
};

test('index.html charge js/main.js, qui importe chaque module de js/ une fois, le démarrage en dernier', () => {
  assert.match(html, /<script type="module" src="js\/main\.js"><\/script>/);
  assert.doesNotMatch(html, /<script src="js\//, 'script classique : passer par un import dans js/main.js');
  // les autres arrivent après le démarrage (js/carte/a-la-demande.js), avec ce qu'ils sont seuls à importer
  const differes = new Set();
  const suivre = f => {
    if (charges.includes(f) || differes.has(f)) return;
    differes.add(f);
    importsDe(f).forEach(suivre);
  };
  const demande = 'js/carte/a-la-demande.js';
  for (const [, m] of readFileSync(join(ROOT, demande), 'utf8').matchAll(/import\('([^']+)'\)/g))
    suivre(join(dirname(demande), m));
  assert.ok(differes.has('js/vue3d/vue-3d.js') && !charges.some(f => /^js\/(vue3d|schema)\//.test(f)));
  assert.deepEqual([...charges, ...differes].sort(), [...files].sort());
  assert.equal(charges.at(-1), 'js/demarrage.js');
});

test('js/logique/ : aucun accès à la page ni à l’état de l’appli (fonctions pures, testées dans Node)', () => {
  for (const f of files.filter(f => f.startsWith('js/logique/'))) {
    const src = readFileSync(join(ROOT, f), 'utf8');
    const imp = [...src.matchAll(/^import .* from '([^']+)'/gm)].map(m => m[1]);
    assert.ok(
      imp.every(m => /^\.\.\/base\/|^\.\//.test(m)),
      `${f} importe ${imp.join(', ')} : seulement js/base ou js/logique`
    );
    assert.doesNotMatch(src, /\b(document|window|localStorage|navigator)\b/, f);
  }
});

// Imports de chaque fichier de js/ (chemins depuis la racine)
const importsDe = f =>
  [...readFileSync(join(ROOT, f), 'utf8').matchAll(/^import [^;]*? from '([^']+)';/gms)].map(m =>
    join(dirname(f), m[1])
  );

test('couches : js/base n’importe que js/base, et ni js/base ni js/logique n’importent l’état ou les écrans', () => {
  for (const f of files.filter(f => f.startsWith('js/base/')))
    for (const i of importsDe(f)) assert.ok(i.startsWith('js/base/'), `${f} importe ${i}`);
  for (const f of files.filter(f => f.startsWith('js/logique/')))
    for (const i of importsDe(f)) assert.ok(/^js\/(base|logique)\//.test(i), `${f} importe ${i}`);
});

test('accès à la page : js/base seulement dans outils.js, stockage.js et erreurs.js (voir CLAUDE.md)', () => {
  const autorises = new Set(['js/base/outils.js', 'js/base/stockage.js', 'js/base/erreurs.js']);
  for (const f of files.filter(f => f.startsWith('js/base/') && !autorises.has(f))) {
    const src = readFileSync(join(ROOT, f), 'utf8');
    assert.doesNotMatch(src, /\b(document|window|localStorage|navigator)\b/, f);
  }
});

test('dépendances : aucun cycle entre les modules (A importe B qui importe A, directement ou non)', () => {
  // parcours en profondeur : un module rencontré alors qu'il est encore « en cours » ferme un cycle
  const etat = new Map(),
    cycles = [];
  const visite = (f, pile) => {
    etat.set(f, 'en cours');
    for (const i of importsDe(f)) {
      if (etat.get(i) === 'en cours') cycles.push([...pile.slice(pile.indexOf(i)), f, i].join(' → '));
      else if (!etat.has(i)) visite(i, [...pile, f]);
    }
    etat.set(f, 'fini');
  };
  for (const f of files) if (!etat.has(f)) visite(f, []);
  assert.deepEqual(cycles, [], '\n' + cycles.slice(0, 10).join('\n'));
});

test('taille : aucun fichier de js/ ne dépasse 400 lignes (le découper par thème)', () => {
  const longs = files.map(f => [f, readFileSync(join(ROOT, f), 'utf8').split('\n').length]).filter(([, n]) => n > 400);
  assert.deepEqual(longs, []);
});

test('relecture ESLint : aucun nom inconnu, aucune variable inutilisée, aucune erreur classique', () => {
  const out = [];
  for (const f of [...files, 'js/main.js']) {
    const msgs = new Linter().verify(readFileSync(join(ROOT, f), 'utf8'), {
      languageOptions: {
        ecmaVersion: 2024,
        sourceType: 'module',
        globals: globals.browser
      },
      rules: RULES
    });
    out.push(...msgs.map(m => `${f}:${m.line}  ${m.message} (${m.ruleId || 'syntaxe'})`));
  }
  assert.deepEqual(out, [], '\n' + out.join('\n'));
});

// Règle maison : une condition « a ? b : c ? d : e ? f : g » (trois niveaux ou plus) se lit mal ; l'écrire
// avec des if/return, ou une table de correspondance.
const ternaires = {
  meta: { type: 'suggestion' },
  create: ctx => {
    const prof = n => (n.type === 'ConditionalExpression' ? 1 + Math.max(prof(n.consequent), prof(n.alternate)) : 0);
    return {
      ConditionalExpression(n) {
        if (n.parent.type === 'ConditionalExpression' && n !== n.parent.test) return; // compté par le parent
        if (prof(n) >= 3)
          ctx.report({ node: n, message: `condition ternaire à ${prof(n)} niveaux : utiliser if/return` });
      }
    };
  }
};
test('lisibilité : pas de condition ternaire à trois niveaux ou plus', () => {
  const out = [];
  for (const f of [...files, 'js/main.js']) {
    const msgs = new Linter().verify(readFileSync(join(ROOT, f), 'utf8'), {
      languageOptions: { ecmaVersion: 2024, sourceType: 'module' },
      plugins: { maison: { rules: { ternaires } } },
      rules: { 'maison/ternaires': 'error' }
    });
    out.push(...msgs.map(m => `${f}:${m.line}  ${m.message}`));
  }
  assert.deepEqual(out, [], '\n' + out.join('\n'));
});

test('relecture ESLint du service worker (sw.js, généré depuis tools/sw-body.js)', () => {
  const msgs = new Linter().verify(readFileSync(join(ROOT, 'sw.js'), 'utf8'), {
    languageOptions: { ecmaVersion: 2024, sourceType: 'script', globals: { ...globals.serviceworker } },
    rules: RULES
  });
  const out = msgs.map(m => `sw.js:${m.line}  ${m.message} (${m.ruleId || 'syntaxe'})`);
  assert.deepEqual(out, [], '\n' + out.join('\n'));
});

// Politique de sécurité sans 'unsafe-inline' pour les styles : un style="…" écrit dans le HTML ou dans un
// gabarit serait refusé par le navigateur (élément sans mise en forme). Utiliser une classe de css/utilitaires.css,
// ou, pour une valeur calculée, le CSSOM (el.style.x = …, voir largeurBarres dans js/base/outils.js).
test('styles : ni style="…" ni <style> écrit par le script, CSP sans unsafe-inline', () => {
  const csp = /Content-Security-Policy" content="([^"]+)"/.exec(html)[1];
  assert.doesNotMatch(csp, /unsafe-inline/);
  const out = [];
  for (const f of ['index.html', ...files]) {
    readFileSync(join(ROOT, f), 'utf8')
      .split('\n')
      .forEach((l, i) => {
        if (/\sstyle=["']|createElement\(['"]style['"]\)|setAttribute\(['"]style['"]/.test(l))
          out.push(`${f}:${i + 1}`);
      });
  }
  assert.deepEqual(out, []);
});

// Types (JSDoc + // @ts-check) des couches base et logique, vérifiés par TypeScript : un paramètre mal nommé,
// une propriété inexistante ou un appel avec le mauvais type de valeur sont signalés (npm run types).
test('types : js/base et js/logique sans erreur de type (TypeScript, jsconfig.json)', () => {
  const tsc = join(ROOT, 'node_modules/typescript/bin/tsc');
  let sortie = '';
  try {
    execFileSync(process.execPath, [tsc, '-p', join(ROOT, 'jsconfig.json')], { encoding: 'utf8' });
  } catch (e) {
    sortie = e.stdout || String(e);
  }
  assert.equal(sortie, '');
});

// Aucune valeur sans type connu. Une position, une étape ou un réseau sans type (« any »)
// laisserait passer une faute de frappe sur leurs propriétés, là où une erreur se paie sur les pistes.
test('types : aucune valeur de type inconnu (noImplicitAny)', () => {
  const tsc = join(ROOT, 'node_modules/typescript/bin/tsc');
  let sortie = '';
  try {
    execFileSync(process.execPath, [tsc, '-p', join(ROOT, 'jsconfig.json'), '--noImplicitAny'], {
      encoding: 'utf8',
      maxBuffer: 1e8
    });
  } catch (e) {
    sortie = e.stdout || String(e);
  }
  assert.deepEqual(
    sortie.split('\n').filter(l => /^js\//.test(l)),
    []
  );
});

test('types : chaque fichier de js/ commence par // @ts-check', () => {
  const sans = files
    .filter(f => /^js\//.test(f))
    .filter(f => !readFileSync(join(ROOT, f), 'utf8').startsWith('// @ts-check'));
  assert.deepEqual(sans, []);
});

// brut(…) contourne l'échappement du gabarit html`…` : son argument doit être un littéral de chaîne écrit dans
// le code (éventuellement concaténé avec +), jamais une variable, une interpolation ou un appel de fonction.
// Une donnée venant d'ailleurs (réseau, sauvegarde, saisie) doit passer par html`…` ou echapper().
function argumentBrutDangereux(src, debut) {
  let i = debut,
    prof = 1;
  while (i < src.length) {
    const c = src[i];
    if (c === "'" || c === '"' || c === '`') {
      i++;
      while (i < src.length && src[i] !== c) {
        if (src[i] === '\\') i++;
        else if (c === '`' && src[i] === '$' && src[i + 1] === '{') return 'interpolation ${…}';
        i++;
      }
      i++;
      continue;
    }
    if (c === '(') return 'appel de fonction';
    if (c === ')') {
      if (--prof === 0) return null;
    } else if (!/[\s+,]/.test(c)) return `expression hors littéral (« ${c} »)`;
    i++;
  }
  return 'parenthèse non fermée';
}
test('brut() : seulement des littéraux écrits dans le code, jamais une donnée (voir docs/developpement.md)', () => {
  const fautes = [];
  for (const f of files) {
    const src = readFileSync(join(ROOT, f), 'utf8');
    for (const m of src.matchAll(/\bbrut\(/g)) {
      const r = argumentBrutDangereux(src, m.index + m[0].length);
      if (r) fautes.push(`${f}:${src.slice(0, m.index).split('\n').length} ${r}`);
    }
  }
  assert.deepEqual(fautes, []);
});

// Setters « pour les tests » : tests/aide.mjs reliait chaque export changerX à la variable du même nom ; les scénarios
// passent maintenant par le vrai chemin (fichier importé, faux réseau, horloge simulée). Plus aucun hook dans le code
// publié : le test empêche de le recréer.
test('hooks de test : aucun setter « pour les tests » dans js/', () => {
  const trouves = files.flatMap(f =>
    readFileSync(join(ROOT, f), 'utf8')
      .split('\n')
      .filter(l => /^export const change\w+ = .*pour les tests/.test(l))
      .map(() => f)
  );
  assert.deepEqual(trouves, []);
});

// Effets de bord à l'import : aucun gestionnaire posé au niveau du module (ex. $('#x').onclick = …), qui
// s'exécuterait dès que main.js importe le fichier. Chaque écran pose ses boutons dans une fonction
// initialiser…(), appelée par js/main.js dans l'ordre voulu.
test('effets de bord à l’import : aucun gestionnaire posé au niveau du module', () => {
  const RE = /^(\$\(|document\.|window\.|GRAND_ECRAN\.|SERVICE_WORKER\.)[^=]*\.(on[a-z]+ =|addEventListener\()/;
  const trouves = files.flatMap(f =>
    readFileSync(join(ROOT, f), 'utf8')
      .split('\n')
      .filter(l => RE.test(l))
      .map(l => `${f}: ${l.slice(0, 60)}`)
  );
  assert.deepEqual(trouves, []);
});

// Un lien sert à aller quelque part : une action (SOS, ouvrir une piste) est un bouton. Un href="#" ajoute une entrée à
// l'historique et est annoncé comme un lien par les lecteurs d'écran.
test('liens : aucun faux lien (href="#") dans la page ni dans le code', () => {
  const trouves = [html, ...tous('js').map(f => readFileSync(join(ROOT, f), 'utf8'))].filter(t =>
    /href=["']#["']/.test(t)
  );
  assert.equal(trouves.length, 0, 'remplacer par un bouton (type="button")');
});

// Code des autres fichiers où un nom peut servir : js/, tests et outils
const ailleurs = ['tests', 'tools'].flatMap(d =>
  readdirSync(join(ROOT, d))
    .filter(f => /\.m?js$/.test(f))
    .map(f => `${d}/${f}`)
);

test('ménage : rien n’est exporté sans servir dans un autre fichier (retirer « export »)', () => {
  const textes = new Map([...tous('js'), ...ailleurs].map(f => [f, readFileSync(join(ROOT, f), 'utf8')]));
  const inutiles = [];
  for (const f of files) {
    for (const [, n] of textes.get(f).matchAll(/^export (?:async )?(?:const|let|function) (\w+)/gm))
      if (![...textes].some(([g, t]) => g !== f && new RegExp(`\\b${n}\\b`).test(t))) inutiles.push(`${f} : ${n}`);
  }
  assert.deepEqual(inutiles, []);
});

test('ménage : chaque id visé par css/ existe dans index.html ou js/', () => {
  const pages =
    html +
    tous('js')
      .map(f => readFileSync(join(ROOT, f), 'utf8'))
      .join('\n');
  const orphelins = new Set();
  for (const f of readdirSync(join(ROOT, 'css')).filter(f => f.endsWith('.css'))) {
    const css = readFileSync(join(ROOT, 'css', f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    for (const [selecteur] of css.matchAll(/[^{}]+(?=\{)/g))
      for (const [, id] of selecteur.matchAll(/#([a-zA-Z][\w-]*)/g))
        if (!new RegExp(`(?<![\\w-])${id}(?![\\w-])`).test(pages)) orphelins.add(`${f} : #${id}`);
  }
  assert.deepEqual([...orphelins], []);
});
