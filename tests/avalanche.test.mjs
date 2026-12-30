// Risque d'avalanche : ce qui vaut aujourd'hui, ce qui est périmé, et l'affichage dans l'appli, gardé sans réseau.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { direRisque, lireBulletins, risquesDuJour } from '../js/logique/avalanche.js';
import { browser, openApp, preparer, pret, server } from './aide.mjs';

preparer();

// l'appli est ouverte le 22 mars 2027 à 10:30 (openApp)
const T = Date.parse('2027-03-22T10:30:00+01:00');
const fichier = (b = {}) => ({
  format: 'bulletins',
  version: 1,
  avalanche: {
    6: {
      emis: '2027-03-21T15:20:00.000Z',
      fin: '2027-03-22T17:00:00.000Z',
      risque: 3,
      bas: 2,
      haut: 3,
      altitude: 2200,
      resume: 'Plaques ventées au nord.',
      suite: { jour: '2027-03-23', risque: 4 },
      ...b
    }
  }
});

test('avalanche : bulletin valable, puis tendance, puis plus rien', () => {
  const b = lireBulletins(fichier());
  const [r] = risquesDuJour(b, T, '2027-03-22');
  assert.equal(direRisque(r), '3 sur 5, marqué, au-dessus de 2200 m ; 2, limité, plus bas');
  const [demain] = risquesDuJour(b, T + 864e5, '2027-03-23');
  assert.deepEqual([demain.risque, demain.bulletin], [4, undefined]);
  assert.deepEqual(risquesDuJour(b, T + 2 * 864e5, '2027-03-24'), []);
  assert.deepEqual(risquesDuJour(null, T, '2027-03-22'), []);
});

test('avalanche : un fichier abîmé ou inconnu est refusé', () => {
  assert.equal(lireBulletins({ format: 'autre' }), null);
  assert.equal(lireBulletins(null), null);
  assert.deepEqual(lireBulletins(fichier({ risque: 7 })), {});
  assert.deepEqual(lireBulletins(fichier({ fin: 'demain' })), {});
});

test('avalanche : carte dans Aujourd’hui et ligne dans SOS, gardées sans réseau', async () => {
  const { page, errors } = await openApp(browser, server.url, { serviceWorkers: 'block' });
  let coupe = false;
  await page.route(/raw\.githubusercontent\.com\/tortachi\/carte-rando/, r =>
    coupe
      ? r.abort('internetdisconnected')
      : r.fulfill({ headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(fichier()) })
  );
  await page.reload();
  await page.waitForFunction(() => localStorage.getItem('tvi3.bera'));
  coupe = true;
  await page.reload();
  await pret(page);
  await page.evaluate(() => /** @type {any} */ (window).afficherEcran('vToday'));
  assert.match(await page.textContent('#tdBera summary'), /Avalanche : 3 sur 5, marqué/);
  assert.match(await page.textContent('#tdBera'), /Hors-piste seulement/);
  await page.evaluate(() => /** @type {any} */ (window).afficherEcran('vSos'));
  assert.match(await page.textContent('#sosBera'), /3 sur 5, marqué/);
  assert.deepEqual(errors, []);
  await page.close();
});
