// Calculs ajoutés : froid ressenti, vent, longs plats, préférences de pistes (Node, sans navigateur)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { directionVent, ressenti, versantAbrite } from '../js/logique/confort.js';
import { dureePiste, plusLongPlat } from '../js/logique/detail-piste.js';
import { poids } from '../js/logique/gouts.js';

test('froid ressenti : table d’Environnement Canada, et rien sans vent ni au-dessus de 10 °C', () => {
  assert.equal(Math.round(ressenti(-10, 30)), -20);
  assert.equal(Math.round(ressenti(0, 20)), -5);
  assert.equal(ressenti(-10, 0), -10);
  assert.equal(ressenti(15, 50), 15);
});
test('vent : il vient du nord-ouest, le versant sud-est est abrité', () => {
  assert.equal(directionVent(315), 'du nord-ouest');
  assert.equal(versantAbrite(315), 'sud-est');
  assert.equal(directionVent(359), 'du nord');
});
test('piste : long plat et durée', () => {
  assert.equal(plusLongPlat([200, 150, 148, 146, 100], 800), 400);
  assert.equal(plusLongPlat([200, 150, 100], 800), 0);
  assert.equal(plusLongPlat(undefined, 800), 0);
  assert.equal(dureePiste({ c: 'b', L: 1000 }, 1), 180);
});
test('préférences : une noire attire ou repousse selon le choix', () => {
  assert.ok(poids('noires', 0, 60, 600, undefined, 'n') < poids('noires', 0, 60, 600, undefined, 'b'));
  assert.ok(poids('douces', 0, 60, 600, undefined, 'n') > poids('douces', 0, 60, 600, undefined, 'b'));
});
