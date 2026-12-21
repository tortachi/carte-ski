// Corrections de la revue : la touche Échap ferme la fiche, et son état (aria-hidden) suit son ouverture.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { lancerNavigateur, openApp, serve } from './aide.mjs';

let srv, browser;
before(async () => {
  srv = await serve();
  browser = await lancerNavigateur();
});
after(async () => {
  await browser?.close();
  srv?.close();
});
const ouvrir = opt => openApp(browser, srv.url, { serviceWorkers: 'block', ...opt });

test('fiche : Échap la ferme et aria-hidden suit son état', async () => {
  const { page } = await ouvrir();
  const etat = () =>
    page.evaluate(() => ({
      ouverte: document.querySelector('#sheet').classList.contains('on'),
      cache: document.querySelector('#sheet').getAttribute('aria-hidden')
    }));
  await page.evaluate(() => {
    document.querySelector('#sheet').classList.add('on');
    document.querySelector('#sheet').setAttribute('aria-hidden', 'false');
  });
  assert.deepEqual(await etat(), { ouverte: true, cache: 'false' });
  await page.keyboard.press('Escape');
  assert.deepEqual(await etat(), { ouverte: false, cache: 'true' });
});
