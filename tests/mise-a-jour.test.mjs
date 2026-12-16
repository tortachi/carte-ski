// Mise à jour de l'appli (service worker) dans un vrai navigateur : une nouvelle version attend au lieu de
// prendre la main pendant que l'ancien code tourne, puis s'installe à un moment sûr, page rechargée.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serve, openApp } from './aide.mjs';

// version servie (10 caractères hexadécimaux, comme celles de build-sw.mjs) ; legacy = version d'avant ce
// mécanisme, qui ne sait pas attendre (pas de marque SKIP_MSG dans son cache)
let ver = 'aaaaaaaaaa',
  legacy = false,
  change = null, // fichier présenté comme modifié dans la nouvelle version (son empreinte dans H)
  vus = []; // fichiers demandés au serveur
let server, browser;
before(async () => {
  server = await serve({
    rewrite: (p, body) => {
      vus.push(p);
      if (p !== '/sw.js') return body;
      let s = String(body).replace(/ski-[0-9a-f]{10}/g, 'ski-' + ver);
      if (change) s = s.replace(new RegExp(`"${change}":"[0-9a-f]{10}"`), `"${change}":"0000000000"`);
      if (legacy) s = s.replace("await c.put(SKIP_MSG,new Response('1'));", '');
      return Buffer.from(s);
    }
  });
  browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

// ouvre l'appli et attend que le service worker gère la page ; « marque » repère un rechargement
async function ouvrir() {
  const { page, errors } = await openApp(browser, server.url);
  await page.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 60000 });
  await page.evaluate(() => (window.marque = 1));
  return { page, errors };
}
const etat = page =>
  page.evaluate(async () => ({
    marque: window.marque || 0,
    version: await verCur(),
    caches: (await caches.keys()).filter(k => k.startsWith('ski-')).sort()
  }));
// version gérant la page, après rechargement (waitForFunction n'attend pas une condition asynchrone)
const versionEnService = async (page, v) => assert.equal((await etat(page)).version, v);
const nouvelleVersion = async (page, v) => {
  ver = v;
  await page.evaluate(async () => {
    const r = await navigator.serviceWorker.getRegistration();
    await r.update();
  });
};

test('nouvelle version : attend pendant que la page tourne, puis s’installe au retour au premier plan', async () => {
  ver = 'aaaaaaaaaa';
  legacy = false;
  const { page, errors } = await ouvrir();
  assert.deepEqual(await etat(page), { marque: 1, version: 'aaaaaaaaaa', caches: ['ski-aaaaaaaaaa'] });

  // guidage en cours : la nouvelle version, téléchargée, attend sans recharger la page
  await page.evaluate(() => (GUIDE = { factice: 1 }));
  await nouvelleVersion(page, 'bbbbbbbbbb');
  // fin du téléchargement de la nouvelle version (swInstalled : js/15-outils-ski.js)
  assert.ok(await page.evaluate(async () => !!(await swInstalled(await navigator.serviceWorker.getRegistration()))));
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await page.waitForTimeout(500);
  assert.deepEqual(await etat(page), {
    marque: 1,
    version: 'aaaaaaaaaa',
    caches: ['ski-aaaaaaaaaa', 'ski-bbbbbbbbbb']
  });

  // fin du guidage, l'appli revient au premier plan : nouvelle version installée, page rechargée
  await page.evaluate(() => {
    GUIDE = null;
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.waitForFunction(() => !window.marque && !document.getElementById('loading'), null, { timeout: 30000 });
  await versionEnService(page, 'bbbbbbbbbb');
  assert.deepEqual(await etat(page), { marque: 0, version: 'bbbbbbbbbb', caches: ['ski-bbbbbbbbbb'] });
  assert.deepEqual(errors, []);
  await page.context().close();
});

test('bouton « Version » : télécharge la nouvelle version et l’installe tout de suite', async () => {
  ver = 'cccccccccc';
  legacy = false;
  const { page } = await ouvrir();
  ver = 'dddddddddd';
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => true });
    verUpdate();
  });
  await page.waitForFunction(() => !window.marque && !document.getElementById('loading'), null, { timeout: 60000 });
  await versionEnService(page, 'dddddddddd');
  await page.context().close();
});

test('depuis une ancienne version (sans attente) : la nouvelle prend la main d’elle-même', async () => {
  ver = 'eeeeeeeeee';
  legacy = true;
  const { page } = await ouvrir();
  legacy = false;
  await nouvelleVersion(page, 'ffffffffff');
  // l'ancien code de la page n'enverra jamais 'skip' : la nouvelle version ne doit pas rester en attente
  await page.waitForFunction(() => !window.marque && !document.getElementById('loading'), null, { timeout: 60000 });
  await versionEnService(page, 'ffffffffff');
  await page.context().close();
});

test('premier lancement : la prise en main par le service worker ne recharge pas la page', async () => {
  ver = '1111111111';
  const { page } = await openApp(browser, server.url);
  await page.evaluate(() => (window.marque = 1));
  await page.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 60000 });
  await page.waitForTimeout(500);
  assert.equal(await page.evaluate(() => window.marque), 1);
  await page.context().close();
});

test('mise à jour : seuls les fichiers modifiés sont téléchargés, les autres sont recopiés', async () => {
  ver = '1111111111';
  legacy = false;
  change = null;
  const { page } = await ouvrir();
  vus = [];
  change = 'js/07-vues.js';
  await nouvelleVersion(page, '2222222222');
  assert.ok(await page.evaluate(async () => !!(await swInstalled(await navigator.serviceWorker.getRegistration()))));
  change = null;
  const telecharges = vus.filter(p => p !== '/sw.js');
  await page.context().close();
  assert.deepEqual(telecharges, ['/js/07-vues.js']);
});
