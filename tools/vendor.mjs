// Fabrique vendor/three.js : les morceaux de three.js (paquet npm « three », version figée dans package.json)
// dont la vue 3D se sert, réunis et compactés en un seul module ES par esbuild, servi tel quel au téléphone.
//   node tools/vendor.mjs   (ou npm run vendor) après avoir changé la version de three ou la liste ci-dessous
//
// Pourquoi un seul fichier fabriqué : depuis la version 0.160, three.js n'existe plus qu'en modules ES
// (build/three.module.js + three.core.js, 2,1 Mo non compactés) et OrbitControls importe « three » par son nom
// de paquet, ce qu'un navigateur ne sait résoudre qu'avec une « importmap » écrite dans la page, refusée par
// notre CSP (pas de script en ligne). esbuild résout ces imports et ne garde que ce qui sert (≈ 550 Ko, moins que
// three.min.js + OrbitControls.js de la version 0.128 utilisée avant).
// Le paquet reste déclaré dans package.json pour que GitHub signale ses failles connues et que Dependabot
// propose ses mises à jour ; le test « vendor » refait le fichier et vérifie que vendor/three.js est identique.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { build } from 'esbuild';
const ROOT = new URL('..', import.meta.url).pathname;

// Ce que js/vue3d/ importe de vendor/three.js (à compléter si la vue 3D se sert d'une autre classe)
export const MORCEAUX = [
  'BufferGeometry',
  'CanvasTexture',
  'Color',
  'ColorManagement',
  'DirectionalLight',
  'Fog',
  'Group',
  'HemisphereLight',
  'Line',
  'LineBasicMaterial',
  'LinearSRGBColorSpace',
  'Mesh',
  'MeshBasicMaterial',
  'MeshLambertMaterial',
  'PerspectiveCamera',
  'PlaneGeometry',
  'Scene',
  'SphereGeometry',
  'Vector3',
  'WebGLRenderer'
];

// Contenu de vendor/three.js (même entrée, même version : toujours les mêmes octets)
export async function fabriquer() {
  const r = await build({
    stdin: {
      contents:
        `export { ${MORCEAUX.join(', ')} } from 'three';\n` +
        `export { OrbitControls } from 'three/addons/controls/OrbitControls.js';\n`,
      resolveDir: ROOT
    },
    bundle: true,
    format: 'esm',
    minify: true,
    legalComments: 'inline',
    // fichier généré : ses types ne sont pas vérifiés (le code de l'appli, lui, l'est)
    banner: { js: '// @ts-nocheck' },
    target: 'es2020',
    write: false
  });
  return Buffer.from(r.outputFiles[0].contents);
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  const b = await fabriquer();
  mkdirSync(join(ROOT, 'vendor'), { recursive: true });
  writeFileSync(join(ROOT, 'vendor/three.js'), b);
  console.log(`vendor/three.js : ${Math.round(b.length / 1024)} Ko`);
}
