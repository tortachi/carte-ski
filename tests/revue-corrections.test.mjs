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

test('boutons : action principale bleue et destructif rouge, en clair et en sombre', async () => {
  for (const theme of ['light', 'dark']) {
    const { page } = await ouvrir();
    await page.emulateMedia({ colorScheme: theme });
    const couleurs = await page.evaluate(() => {
      const mk = c => {
        const e = document.createElement('button');
        e.className = c;
        e.textContent = 'x';
        document.body.appendChild(e);
        const s = getComputedStyle(e);
        return { fond: s.backgroundColor, texte: s.color };
      };
      return { principal: mk('btn'), acc: mk('btn acc'), danger: mk('btn danger') };
    });
    assert.equal(couleurs.principal.fond, couleurs.acc.fond, `${theme} : .btn.acc doit suivre .btn`);
    assert.equal(couleurs.danger.fond, 'rgb(192, 57, 43)', `${theme} : destructif en rouge --danger`);
    assert.equal(couleurs.principal.texte, 'rgb(255, 255, 255)', `${theme} : texte blanc sur le bouton principal`);
    const attendu = theme === 'light' ? 'rgb(14, 74, 92)' : 'rgb(45, 127, 149)';
    assert.equal(couleurs.principal.fond, attendu, `${theme} : bleu principal`);
    await page.close();
  }
});

// Garde sur le code source : ces états ne s'atteignent pas dans un navigateur de test sans position GPS ni
// données de remontées réelles. Le test vérifie que le texte reste en place, pas son affichage.
test('garde source : rappel SOS et message « vieux » des remontées sont présents', async () => {
  const { readFile } = await import('node:fs/promises');
  const sos = await readFile(new URL('../js/ecrans/sos.js', import.meta.url), 'utf8');
  assert.match(sos, /ne remplace ni les secours ni les consignes des pisteurs/);
  const ouv = await readFile(new URL('../js/ouvertures/trajet-ouvertures.js', import.meta.url), 'utf8');
  assert.match(ouv, /f\.niveau === 'vieux'/);
  assert.match(ouv, /l'état a pu changer/);
});
