// Service worker : sw.js est à jour et liste bien tout ce dont l'appli a besoin hors ligne.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';
import { ROOT } from './aide.mjs';

const sw = readFileSync(join(ROOT, 'sw.js'), 'utf8');
const list = name => JSON.parse(new RegExp(`const ${name}=(\\[.*?\\]);`).exec(sw)[1]);

test('sw.js correspond aux fichiers actuels (sinon : node tools/build-sw.mjs)', () => {
  try {
    execFileSync(process.execPath, [join(ROOT, 'tools/build-sw.mjs'), '--check'], { stdio: 'pipe' });
  } catch (e) {
    assert.fail(String(e.stderr).trim());
  }
});

test('tous les fichiers listés existent', () => {
  for (const f of [...list('CORE'), ...list('REST')]) if (f !== './') assert.ok(existsSync(join(ROOT, f)), f);
});

test('chaque script et feuille de style de index.html est gardé hors ligne', () => {
  const html = readFileSync(join(ROOT, 'index.html'), 'utf8');
  const core = new Set(list('CORE'));
  const refs = [
    ...html.matchAll(/<(?:script(?: type="module")? src|link rel="(?:stylesheet|manifest)" href)="([^"]+)"/g)
  ].map(m => m[1]);
  // et les modules importés par js/main.js
  const main = readFileSync(join(ROOT, 'js/main.js'), 'utf8');
  refs.push(...[...main.matchAll(/^import '\.\/([^']+)'/gm)].map(m => 'js/' + m[1]));
  assert.ok(refs.length > 5);
  for (const r of refs) assert.ok(core.has(r), `${r} manque dans sw.js`);
});

test('le service worker ne garde pas sw.js en cache (sinon une copie de plus à chaque vérification)', () => {
  assert.match(sw, /url\.pathname\.endsWith\('\/sw\.js'\)\) return;/);
});

test('le service worker laisse passer le téléchargement de la carte détaillée sans en garder une 2e copie', () => {
  assert.match(sw, /const TUILES_IGN = 'https:\/\/data\.geopf\.fr\/wmts';/);
  assert.match(sw, /if \(req\.cache === 'no-store'\) return;/);
});

test('une nouvelle version efface les anciennes, pas les tuiles IGN ni les caches d’un autre site', async () => {
  const V = /const V='(ski-[0-9a-f]+)'/.exec(sw)[1],
    ecouteurs = {},
    noms = new Set([V, 'ski-0000000000', 'tvi-tiles-rt', 'tvi-tiles-pack', 'autre-site-v3']);
  const self = {
    addEventListener: (type, f) => (ecouteurs[type] = f),
    clients: { claim: async () => {} },
    location: { origin: 'https://exemple.test', href: 'https://exemple.test/sw.js' },
    registration: { scope: 'https://exemple.test/' }
  };
  runInNewContext(sw, {
    self,
    caches: { keys: async () => [...noms], delete: async k => noms.delete(k) },
    URL,
    location: self.location
  });
  let fini;
  ecouteurs.activate({ waitUntil: p => (fini = p) });
  await fini;
  assert.deepEqual([...noms], [V, 'tvi-tiles-rt', 'tvi-tiles-pack', 'autre-site-v3']);
});
