// Dans un vrai navigateur : fiche médicale, signal SOS, boucle, trajets gardés, filtres.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { errors, page, preparer, ouvrir } from './aide.mjs';
preparer({ avecPage: true });

test('fiche médicale : reprise dans SOS ; les anciennes saisies restent gardées', async () => {
  await page.evaluate(() => {
    localStorage.setItem('tvi3.pense', '{"txt":{"casier":"12"},"gens":["Ana"]}');
    afficherEcran('vMe');
    $('#sPense > details').open = true;
  });
  await page.fill('#pb-allergies', 'Pénicilline <b>');
  await page.press('#pb-allergies', 'Tab');
  assert.deepEqual(JSON.parse(await page.evaluate(() => localStorage.getItem('tvi3.pense'))), {
    txt: { casier: '12', allergies: 'Pénicilline <b>' },
    gens: ['Ana']
  });
  await page.evaluate(() => afficherEcran('vSos'));
  assert.match(await page.innerText('#sosFiche'), /Pénicilline <b>/);
});
test('SOS : le signal s’allume, s’arrête, et la balise part dans le SMS', async () => {
  await page.click('#sosSignal');
  assert.ok(await page.isVisible('#dlgSignal'));
  await page.waitForFunction(() => document.querySelector('#dlgSignal').classList.contains('blanc'));
  await page.click('#signalX');
  assert.ok(await page.isHidden('#dlgSignal'));
  const { page: p, errors: e } = await ouvrir();
  await p.evaluate(() => {
    changerMA_POSITION({ x: 700, y: 800, acc: 10, t: Date.now(), la: 45.45, lo: 6.95 });
    afficherEcran('vSos');
  });
  await p.waitForSelector('#sosSms', { timeout: 8000 });
  await p.fill('#sosBalise', '12');
  assert.match(decodeURIComponent(await p.getAttribute('#sosSms', 'href')), /Balise de piste n° 12/);
  await p.close();
  assert.deepEqual(e, []);
});
test('boucle : part et revient au même endroit, par une piste à son niveau, dans le temps voulu', async () => {
  await page.evaluate(() => {
    afficherEcran('vToday');
    ouvrirItineraire();
    $('#bDet').open = true;
    $('#rFrom').value = 'v:lac';
  });
  await page.click('[data-boucle="120"]');
  await page.waitForSelector('#bOut .card', { timeout: 30000 });
  await page.click('[data-bvoir="0"]');
  assert.match(await page.evaluate(() => VUE_TRAJET.title), /^Boucle par /);
  const bouts = await page.evaluate(() => {
    const s = VUE_TRAJET.segs;
    const [a, b] = [s[0], s[s.length - 1]];
    return Math.hypot(a[0] - b[b.length - 2], a[1] - b[b.length - 1]);
  });
  assert.ok(bouts < 60, `retour à ${Math.round(bouts * 10)} m du départ`);
});
test('trajet gardé : repris d’un appui, même par une remontée', async () => {
  await page.evaluate(() => {
    afficherEcran('vToday');
    ouvrirItineraire();
    $('#rFrom').value = 'v:lac';
    $('#rTo').value = [...$('#rTo').options].find(o => o.value.startsWith('lt:')).value;
  });
  const a = await page.inputValue('#rTo');
  await page.click('[data-garder]');
  assert.match(await page.evaluate(() => localStorage.getItem('tvi3.trajets')), /"a":"lt:l:/);
  await page.evaluate(() => ($('#rTo').value = ''));
  await page.click('[data-garde="0"]');
  assert.equal(await page.inputValue('#rTo'), a);
  await page.click('[data-oublier="0"]');
  assert.equal(await page.locator('[data-garde]').count(), 0);
});
test('pistes : filtres « favorites » et « faites », sans étoiles à donner', async () => {
  await page.evaluate(() => {
    favoris.add(PISTES.find(x => x.n).id);
    afficherEcran('vList');
  });
  await page.selectOption('#etat', 'fav');
  assert.equal(await page.locator('#list .nm[data-id^="p:"]').count(), 1);
  await page.selectOption('#etat', 'faites');
  assert.match(await page.innerText('#vList'), /Aucun/);
  await page.selectOption('#etat', '');
});
test('raccourci SOS de l’icône', async () => {
  const { page: p, errors: e } = await ouvrir();
  await p.goto(new URL('?ecran=sos', p.url()).href);
  await p.waitForSelector('#loading', { state: 'detached' });
  assert.ok(await p.isVisible('#vSos'));
  assert.doesNotMatch(p.url(), /ecran=/);
  await p.close();
  assert.deepEqual(e, []);
});
test('aucune erreur dans la page partagée', () => assert.deepEqual(errors, []));
