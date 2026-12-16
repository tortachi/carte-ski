#!/usr/bin/env node
// Régénère sw.js : liste des fichiers à garder hors ligne et numéro de version.
// La version est une empreinte du contenu de ces fichiers : elle change dès qu'un fichier change,
// ce qui déclenche la mise à jour sur les téléphones. Chaque fichier a aussi sa propre empreinte (H) : à la
// mise à jour, un fichier inchangé est recopié depuis la version précédente au lieu d'être retéléchargé
// (sans cela, une ligne changée faisait retélécharger les 14 Mo du site). À lancer avant chaque envoi sur GitHub :
//   node tools/build-sw.mjs          écrit sw.js
//   node tools/build-sw.mjs --check  vérifie seulement que sw.js est à jour (utilisé par les tests)
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

const walk = dir =>
  readdirSync(join(ROOT, dir), { withFileTypes: true }).flatMap(e =>
    e.isDirectory() ? walk(`${dir}/${e.name}`) : [`${dir}/${e.name}`]
  );
const sorted = a => [...a].sort((x, y) => (x < y ? -1 : x > y ? 1 : 0));

// Indispensables au démarrage : l'installation échoue si l'un d'eux manque.
const CORE = sorted([
  'index.html',
  'manifest.webmanifest',
  'data.json',
  'graph.json',
  'relief.png',
  ...walk('js').filter(f => f.endsWith('.js')),
  ...walk('css'),
  ...walk('icons').filter(f => !f.endsWith('/og.jpg')), // image d'aperçu des liens : inutile hors ligne
  ...walk('vendor')
]);
// Fonds de carte et calques de soleil : téléchargés un par un, une erreur n'empêche pas l'installation.
const REST = sorted([...walk('fond').filter(f => f.endsWith('.webp')), ...walk('sun').filter(f => f.endsWith('.png'))]);

// Partie fixe du service worker (sans sa ligne de commentaire d'en-tête)
const BODY = readFileSync(new URL('./sw-body.js', import.meta.url), 'utf8')
  .split('\n')
  .filter(l => !l.startsWith('// Partie fixe'))
  .join('\n')
  .trim();

// la partie fixe compte aussi : un changement du service worker lui-même donne une nouvelle version
const hash = createHash('sha256').update(BODY);
const H = {};
for (const f of [...CORE, ...REST]) {
  const b = readFileSync(join(ROOT, f));
  hash.update(f + '\0');
  hash.update(b);
  H[f === 'index.html' ? './' : f] = createHash('sha256').update(b).digest('hex').slice(0, 10);
}
if (CORE.includes('index.html')) H['index.html'] = H['./'];
const version = hash.digest('hex').slice(0, 10);

const sw = `// Service worker : carte utilisable hors-ligne. Version ${version}
// Fichier généré par tools/build-sw.mjs : ne pas modifier à la main.
const V='ski-${version}';
const CORE=${JSON.stringify(['./', ...CORE])};
const REST=${JSON.stringify(REST)};
const H=${JSON.stringify(H)};
${BODY}
`;

const out = join(ROOT, 'sw.js');
if (process.argv.includes('--check')) {
  if (!existsSync(out) || readFileSync(out, 'utf8') !== sw) {
    console.error("sw.js n'est pas à jour : lancez « node tools/build-sw.mjs » puis renvoyez le fichier.");
    process.exit(1);
  }
  console.log(`sw.js à jour (version ${version}, ${CORE.length + REST.length} fichiers).`);
} else {
  writeFileSync(out, sw);
  console.log(
    `sw.js écrit : version ${version}, ${CORE.length} fichiers indispensables + ${REST.length} fonds et calques.`
  );
}
