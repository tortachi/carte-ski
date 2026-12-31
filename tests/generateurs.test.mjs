// Programmes de tools/donnees : ils savent encore refaire le relief et le réseau de l'appli.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, readJSON } from './aide.mjs';
import { CADRE_GEO, METRES_PAR_LAT, METRES_PAR_LON } from '../js/base/constantes.js';
import { BB, KX, KY, lirePNG } from '../tools/donnees/commun.mjs';
import { gares, temps } from '../tools/donnees/comparer.mjs';
import { construireData } from '../tools/donnees/data.mjs';
import { reliefMoyen, reliefPNG } from '../tools/donnees/relief.mjs';
import { construireReseau } from '../tools/donnees/reseau.mjs';

const donnees = readJSON('data.json'),
  corrections = readJSON('tools/donnees/corrections.json');

test('même projection que l’appli', () => {
  assert.deepEqual([BB, KX, KY], [CADRE_GEO, METRES_PAR_LON, METRES_PAR_LAT]);
});

test('relief.mjs refait les altitudes de relief.png', () => {
  const appli = lirePNG(readFileSync(join(ROOT, 'relief.png'))),
    refait = lirePNG(reliefPNG(reliefMoyen()));
  assert.deepEqual([refait.largeur, refait.hauteur], [appli.largeur, appli.hauteur]);
  assert.ok(Buffer.from(refait.pixels).equals(Buffer.from(appli.pixels)));
});

test('reseau.mjs refait un réseau aux mêmes temps entre les gares que graph.json', () => {
  const appli = readJSON('graph.json'),
    { graph } = construireReseau(donnees, corrections, readJSON('tools/donnees/reparations.json'));
  const avant = gares(appli, donnees),
    apres = gares(graph, donnees),
    ecarts = [];
  let compares = 0;
  avant.forEach(([id, , haut], i) => {
    const a = temps(appli, donnees, haut),
      b = temps(graph, donnees, apres[i][2]);
    avant.forEach(([vers, bas], j) => {
      const x = a[bas],
        y = b[apres[j][1]];
      if (Number.isFinite(x)) compares++;
      if (x !== y && !(Math.abs(x - y) < 60)) ecarts.push(`${id} → ${vers} : ${x} s, refait ${y} s`);
    });
  });
  assert.ok(compares > 5000, `trajets comparés : ${compares}`);
  // quelques jonctions corrigées à la main peuvent s'écarter un jour : au plus 1 % des trajets
  assert.ok(ecarts.length <= compares / 100, `${ecarts.length} écarts : ${ecarts.slice(0, 5).join(' ; ')}`);
});

test('data.mjs garde les identifiants, sans doublon', () => {
  const { data, bilan } = construireData(readJSON('tools/donnees/osm.json'), corrections, donnees);
  const ids = [...data.pistes, ...data.lifts, ...data.pois].map(x => x.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(bilan.pistes[1] >= 0.85 * donnees.pistes.length, `pistes reprises : ${bilan.pistes[1]}`);
  assert.ok(bilan.lifts[1] >= 0.95 * donnees.lifts.length, `remontées reprises : ${bilan.lifts[1]}`);
});
