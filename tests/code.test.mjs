// Relecture automatique du code (ESLint) : nom de variable mal tapé ou supprimé, import oublié, code mort, etc.
// Chaque fichier de js/ est un module ES : il est relu seul, et un nom qu'il n'importe pas est signalé.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { Linter } from 'eslint';
import globals from 'globals';
import { ROOT } from './aide.mjs';

const html = readFileSync(join(ROOT, 'index.html'), 'utf8');
const main = readFileSync(join(ROOT, 'js/main.js'), 'utf8');
const numerotes = [...main.matchAll(/^import \* as \w+ from '\.\/(\d\d-[^']+\.js)';$/gm)].map(m => 'js/' + m[1]);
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

test('index.html charge js/main.js, qui importe tous les modules de js/ dans l’ordre des numéros', () => {
  assert.match(html, /<script type="module" src="js\/main\.js"><\/script>/);
  assert.doesNotMatch(html, /<script src="js\//, 'script classique : passer par un import dans js/main.js');
  const all = readdirSync(join(ROOT, 'js'))
    .filter(f => /^\d\d-.*\.js$/.test(f))
    .map(f => 'js/' + f);
  assert.deepEqual(numerotes, all.sort());
});

test('js/logique/ : aucun accès à la page ni à l’état de l’appli (fonctions pures, testées dans Node)', () => {
  for (const f of files.filter(f => f.startsWith('js/logique/'))) {
    const src = readFileSync(join(ROOT, f), 'utf8');
    const imp = [...src.matchAll(/^import .* from '([^']+)'/gm)].map(m => m[1]);
    assert.ok(
      imp.every(m => /^\.\.\/0[0-3]-|^\.\//.test(m)),
      `${f} importe ${imp.join(', ')} : seulement js/00 à 03 ou js/logique`
    );
    assert.doesNotMatch(src, /\b(document|window|localStorage|navigator)\b/, f);
  }
});

test('modules : au chargement, la couche de base (00 à 02) n’importe aucun fichier suivant', () => {
  // sinon l'ordre de chargement changerait, et un module lirait une valeur pas encore définie
  for (const f of numerotes.slice(0, 3)) {
    const imp = [...readFileSync(join(ROOT, f), 'utf8').matchAll(/^import .* from '\.\/(\d\d)-/gm)].map(m => m[1]);
    assert.ok(
      imp.every(n => n < f.slice(3, 5)),
      `${f} importe ${imp.join(', ')}`
    );
  }
});

test('relecture ESLint : aucun nom inconnu, aucune variable inutilisée, aucune erreur classique', () => {
  const out = [];
  for (const f of [...files, 'js/main.js']) {
    const msgs = new Linter().verify(readFileSync(join(ROOT, f), 'utf8'), {
      languageOptions: {
        ecmaVersion: 2024,
        sourceType: 'module',
        // THREE : three.js, chargé à la demande par la vue 3D (vendor/)
        globals: { ...globals.browser, THREE: 'readonly' }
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
// gabarit serait refusé par le navigateur (élément sans mise en forme). Utiliser une classe de css/app.css,
// ou, pour une valeur calculée, le CSSOM (el.style.x = …, voir barW dans js/01-outils.js).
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
