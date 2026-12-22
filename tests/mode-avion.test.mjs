// Mode avion, comme sur les pistes : l'appli a été ouverte une fois avec du réseau, puis plus rien ne répond (le serveur
// est vraiment arrêté). On la ferme, on la rouvre, et tout ce qui sert en montagne doit marcher.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { lancerNavigateur, openApp, pret, ROOT, serve } from './aide.mjs';

let server, browser;
before(async () => {
  server = await serve();
  browser = await lancerNavigateur();
});
after(async () => {
  await browser?.close();
  server?.close();
});

test('mode avion : l’appli se rouvre, cherche, calcule un trajet et donne la position au SOS', async () => {
  const { page: p, errors } = await openApp(browser, server.url);
  // premier lancement terminé : service worker en place, tous les fichiers et fonds de carte gardés
  await p.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 60000 });
  // (tout ce que liste sw.js : fichiers indispensables, puis fonds)
  const attendus = Object.keys(
    JSON.parse(readFileSync(join(ROOT, 'sw.js'), 'utf8').match(/EMPREINTES\s*=\s*(\{[^}]*\})/)[1])
  );
  const manquants = await p.evaluate(async liste => {
    let reste = liste;
    for (let i = 0; i < 600 && reste.length; i++) {
      const la = await Promise.all(reste.map(u => caches.match(u)));
      reste = reste.filter((_, n) => !la[n]);
      if (reste.length) await new Promise(r => setTimeout(r, 100));
    }
    return reste;
  }, attendus);
  assert.deepEqual(manquants, [], 'tout est gardé dans le téléphone');

  // plus aucun réseau, appli fermée puis rouverte
  server.couper();
  const coupe = await p.evaluate(() =>
    fetch('sw.js', { cache: 'no-store' }).then(
      () => false,
      () => true
    )
  );
  assert.equal(coupe, true, 'le serveur ne répond vraiment plus');
  await p.goto(server.url);
  await pret(p);

  // carte : pistes, fond et relief (altitudes) viennent du téléphone
  const carte = await p.evaluate(async () => {
    const image = new Image();
    image.src = $('#gBg image').getAttribute('href');
    await image.decode();
    await altitudes();
    const v = VILLAGES.find(x => x[0] === 'claret');
    return { pistes: PISTES.length, fond: image.naturalWidth, relief: !!ALTITUDES, village: !!v };
  });
  assert.ok(carte.pistes > 100);
  assert.ok(carte.fond > 1000);
  assert.deepEqual([carte.relief, carte.village], [true, true]);

  // chercher
  await p.click('[data-v=vList]');
  await p.fill('#q', 'grande motte');
  await p.waitForFunction(() => /Grande Motte/.test($('#list').textContent));

  // trajet, avec de vrais appuis
  await p.click('[data-v=vToday]');
  await p.evaluate(() => ($('#tdItin').open = true));
  await p.selectOption('#rFrom', 'v:claret');
  await p.selectOption('#rTo', 'v:daille');
  await p.click('#rGo');
  await p.waitForSelector('#rOut .res');
  assert.match(await p.textContent('#rOut'), /\d{1,2}[:h ]+\d{2}/, 'une heure d’arrivée');
  assert.equal(await p.locator('#rOut [role=alert]').count(), 0);

  // SOS : position et numéros
  await p.evaluate(() => {
    const s = PISTES.find(x => x.n && x.c === 'r').s[0];
    changerMA_POSITION({ x: s[0], y: s[1], acc: 8, t: Date.now() });
  });
  await p.click('[data-v=vMap]');
  await p.click('#sosBtn');
  await p.waitForSelector('#sosPos a[href^="sms:"]');
  const sms = decodeURIComponent(await p.getAttribute('#sosPos a[href^="sms:"]', 'href'));
  assert.match(sms, /Position : 45\.\d{5}, [67]\.\d{5}/);
  assert.ok(await p.isVisible('a[href="tel:112"]'));

  // les autres écrans s'ouvrent aussi, sans erreur ni message d'échec
  await p.click('#sosBack');
  for (const v of ['vMe', 'vToday', 'vMap']) await p.click(`[data-v=${v}]`);
  assert.equal(await p.evaluate(() => localStorage.getItem('tvi3.err')), null, 'journal des erreurs vide');
  assert.deepEqual(errors, []);
  await p.close();
});
