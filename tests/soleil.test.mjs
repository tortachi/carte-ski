// Calques d'ombre (sun/) et ensoleillement des pistes (data.json, champ « sun ») : tools/soleil.mjs doit savoir
// les refaire à partir du relief. Les fichiers actuels ont été calculés sur un relief plus fin : on demande
// le même résultat à quelques cases et quelques chiffres près, sur trois heures de la journée.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { readJSON, ROOT } from './aide.mjs';
import { SAISON } from '../js/base/saison.js';
import { positionSoleil } from '../js/logique/soleil.js';
import { accord, calque, ensoleillement, lireCalque, lireRelief, nomCalque } from '../tools/soleil.mjs';

const relief = lireRelief();
const HEURES = [480, 720, 1020]; // 8:00, 12:00, 17:00
const masques = HEURES.map(m => calque(relief, SAISON.calquesSoleil, m));

test('position du soleil le jour des calques : levé à l’est, au sud à midi et demi, couché à l’ouest', () => {
  const [az8, h8] = positionSoleil(SAISON.calquesSoleil, 480),
    [az, h] = positionSoleil(SAISON.calquesSoleil, 750),
    [az18, h18] = positionSoleil(SAISON.calquesSoleil, 1080);
  assert.ok(az8 > 90 && az8 < 120 && h8 > 5 && h8 < 25, `8:00 : ${az8}° ${h8}°`);
  assert.ok(Math.abs(az - 180) < 10 && h > 40 && h < 50, `12:30 : ${az}° ${h}°`);
  assert.ok(az18 > 250 && az18 < 280 && h18 > 0 && h18 < 15, `18:00 : ${az18}° ${h18}°`);
});

test('calques d’ombre : refaits à partir du relief, au moins 98 % des cases comme les fichiers de sun/', () => {
  HEURES.forEach((m, i) => {
    const a = accord(masques[i], join(ROOT, nomCalque(m)));
    assert.ok(a >= 0.98, `${nomCalque(m)} : ${(a * 100).toFixed(1)} %`);
  });
});

test('ensoleillement des pistes : refait à partir des calques, 90 % des chiffres identiques, 98 % à un près', () => {
  const actuels = HEURES.map(m => lireCalque(join(ROOT, nomCalque(m))));
  const idx = HEURES.map(m => (m - 480) / 30);
  let egaux = 0,
    proches = 0,
    total = 0;
  for (const p of readJSON('data.json').pistes.filter(p => p.sun)) {
    const s = ensoleillement(relief, p, actuels);
    idx.forEach((j, i) => {
      total++;
      if (s[i] === p.sun[j]) egaux++;
      if (Math.abs(+s[i] - +p.sun[j]) <= 1) proches++;
    });
  }
  assert.ok(egaux / total >= 0.9, `identiques : ${((egaux / total) * 100).toFixed(1)} %`);
  assert.ok(proches / total >= 0.98, `à un près : ${((proches / total) * 100).toFixed(1)} %`);
});
