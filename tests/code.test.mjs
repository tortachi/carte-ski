// Relecture automatique du code (ESLint) : nom de variable mal tapé ou supprimé, code mort, etc.
// Les modules de js/ partagent leurs variables (ce sont de simples scripts, voir README) : relus un par un,
// chacun semblerait utiliser des noms inconnus. On les relit donc mis bout à bout, dans l'ordre où
// index.html les charge, et chaque problème est rapporté au bon fichier et à la bonne ligne.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Linter } from 'eslint';
import globals from 'globals';
import { ROOT } from './aide.mjs';

const html = readFileSync(join(ROOT, 'index.html'), 'utf8');
const files = [...html.matchAll(/<script src="(js\/[^"]+\.js)"><\/script>/g)].map(m => m[1]);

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

test('le code de js/ est chargé par index.html dans l’ordre des numéros', () => {
  assert.ok(files.length > 5);
  assert.deepEqual(files, [...files].sort());
});

test('relecture ESLint : aucun nom inconnu, aucune variable inutilisée, aucune erreur classique', () => {
  const parts = files.map(f => ({ f, src: readFileSync(join(ROOT, f), 'utf8') }));
  // ligne de début de chaque fichier dans le texte mis bout à bout
  let line = 1;
  for (const p of parts) {
    p.start = line;
    line += p.src.split('\n').length;
  }
  const code = parts.map(p => p.src).join('\n');
  const msgs = new Linter().verify(code, {
    languageOptions: {
      ecmaVersion: 2024,
      sourceType: 'script',
      // THREE : three.js, chargé à la demande par la vue 3D (vendor/)
      globals: { ...globals.browser, THREE: 'readonly' }
    },
    rules: RULES
  });
  const where = l => {
    const p = parts.findLast(q => q.start <= l);
    return `${p.f}:${l - p.start + 1}`;
  };
  const out = msgs.map(m => `${where(m.line)}  ${m.message} (${m.ruleId || 'syntaxe'})`);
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
