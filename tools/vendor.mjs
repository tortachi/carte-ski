// Copie three.js (paquet npm « three », version figée dans package.json) dans vendor/, servi tel quel au
// téléphone. Le paquet est déclaré dans package.json pour que GitHub signale ses failles connues et que
// Dependabot propose ses mises à jour ; le test « vendor » vérifie que vendor/ est bien la copie du paquet.
//   node tools/vendor.mjs   (ou npm run vendor) après avoir changé la version de three
// Attention : three.min.js et examples/js/ n'existent plus à partir de la version 0.160 ; y passer demande
// de charger three en module dans js/08-vue-3d.js et de revérifier le rendu de la vue 3D.
import { copyFileSync } from 'node:fs';
import { join } from 'node:path';
const ROOT = new URL('..', import.meta.url).pathname;
export const VENDOR = [
  ['build/three.min.js', 'three.min.js'],
  ['examples/js/controls/OrbitControls.js', 'OrbitControls.js']
];
if (process.argv[1] === new URL(import.meta.url).pathname)
  for (const [from, to] of VENDOR) {
    copyFileSync(join(ROOT, 'node_modules/three', from), join(ROOT, 'vendor', to));
    console.log('vendor/' + to);
  }
