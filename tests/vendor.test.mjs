// three.js est servi depuis vendor/three.js, fabriqué par tools/vendor.mjs à partir du paquet npm déclaré dans
// package.json : le fichier doit correspondre à ce paquet (sinon les alertes de sécurité et les mises à jour
// de Dependabot porteraient sur une autre version), et contenir tout ce que la vue 3D lui demande.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './aide.mjs';
import { fabriquer, MORCEAUX } from '../tools/vendor.mjs';

test('vendor/three.js est fabriqué à partir du paquet three déclaré dans package.json (sinon : npm run vendor)', async () => {
  const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
  assert.match(pkg.devDependencies.three, /^\d+\.\d+\.\d+$/, 'version de three figée');
  assert.match(pkg.devDependencies.esbuild, /^\d+\.\d+\.\d+$/, "version d'esbuild figée");
  assert.ok((await fabriquer()).equals(readFileSync(join(ROOT, 'vendor/three.js'))), 'vendor/three.js est périmé');
});

test('vendor/three.js contient chaque classe de three.js utilisée par la vue 3D', () => {
  const src = readdirSync(join(ROOT, 'js/vue3d'))
    .map(f => readFileSync(join(ROOT, 'js/vue3d', f), 'utf8'))
    .join('\n');
  const utilises = new Set([...src.matchAll(/\bT\.([A-Z]\w*)/g)].map(m => m[1]));
  const manquants = [...utilises].filter(n => n !== 'OrbitControls' && !MORCEAUX.includes(n));
  assert.deepEqual(manquants, [], 'à ajouter à MORCEAUX dans tools/vendor.mjs');
});
