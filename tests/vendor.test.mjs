// three.js est servi depuis vendor/ : ce doit être la copie exacte du paquet npm déclaré dans package.json
// (sinon les alertes de sécurité et les mises à jour de Dependabot porteraient sur une autre version).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './aide.mjs';
import { VENDOR } from '../tools/vendor.mjs';

test('vendor/ est la copie du paquet three déclaré dans package.json (sinon : npm run vendor)', () => {
  const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
  assert.match(pkg.devDependencies.three, /^\d+\.\d+\.\d+$/, 'version figée');
  for (const [from, to] of VENDOR)
    assert.ok(
      readFileSync(join(ROOT, 'node_modules/three', from)).equals(readFileSync(join(ROOT, 'vendor', to))),
      `vendor/${to} diffère de three/${from}`
    );
});
