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
const charges = [...main.matchAll(/^import '\.\/([^']+\.js)';$/gm)].map(m => 'js/' + m[1]);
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
  assert.deepEqual([...charges].sort(), [...files].sort());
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
  const longs = files.map(f => [f, readFileSync(join(ROOT, f), 'utf8').split('\n').length]).filter(([f, n]) => n > 400);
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

test('types : chaque fichier de js/base et js/logique commence par // @ts-check', () => {
  const sans = files
    .filter(f => /^js\/(base|logique)\//.test(f))
    .filter(f => !readFileSync(join(ROOT, f), 'utf8').startsWith('// @ts-check'));
  assert.deepEqual(sans, []);
});
