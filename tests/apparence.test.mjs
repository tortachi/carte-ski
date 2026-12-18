// Apparence : contrastes et accessibilité (axe-core), en clair et en sombre, sur les trois onglets, Chercher et SOS,
// toutes les sections dépliées ; rien ne déborde en largeur sur un petit téléphone.
// Ce test a été ajouté après une régression de contraste (jours passés du planning trop pâles).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { lancerNavigateur, openApp, serve } from './aide.mjs';

let srv, browser, page;
before(async () => {
  srv = await serve();
  browser = await lancerNavigateur();
  ({ page } = await openApp(browser, srv.url, { viewport: { width: 360, height: 740 } }));
  // quelques données, pour que le carnet, les favoris et les défis s'affichent
  await page.evaluate(() => {
    PISTES.filter(p => p.n)
      .slice(0, 12)
      .forEach(p => {
        faites.add(p.id);
        FAITES_LE[p.id] = '2027-03-21';
      });
    favoris.add(PISTES.find(p => p.n).id);
  });
  // le script d'axe est servi par le site de test (même origine) : la CSP de l'appli l'accepte
  await page.addScriptTag({ url: srv.url + 'node_modules/axe-core/axe.min.js' });
});
after(async () => {
  await browser?.close();
  srv?.close();
});

// tout est déplié, pour vérifier aussi le contenu des sections repliées
async function show(view, theme) {
  await page.evaluate(
    async ([v, t]) => {
      if (t) document.documentElement.dataset.theme = t;
      else delete document.documentElement.dataset.theme;
      afficherEcran(v);
      if (v === 'vToday') modeIdees('J');
      document.querySelectorAll(`#${v} details`).forEach(d => (d.open = true));
      if (v === 'vMe') await afficherCarnet();
    },
    [view, theme]
  );
  await page.waitForTimeout(400);
}

const audit = () =>
  page.evaluate(async () => {
    const r = await axe.run(document.querySelector('.view.on'), {
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
      resultTypes: ['violations']
    });
    return r.violations.flatMap(v =>
      v.nodes.slice(0, 3).map(n => `${v.id} : ${n.target.join(' ')} ${n.any[0]?.message || ''}`.trim())
    );
  });

for (const theme of [null, 'dark'])
  for (const view of ['vMap', 'vToday', 'vMe', 'vList', 'vSos'])
    test(`contrastes et accessibilité : ${view}, thème ${theme || 'clair'}`, async () => {
      await show(view, theme);
      assert.deepEqual(await audit(), []);
    });

test('rien ne déborde en largeur sur un téléphone de 360 px', async () => {
  for (const view of ['vToday', 'vMe', 'vList', 'vSos']) {
    await show(view, null);
    const trop = await page.evaluate(v => {
      const w = document.documentElement.clientWidth;
      return [...document.querySelectorAll(`#${v} *`)]
        .filter(e => {
          const r = e.getBoundingClientRect();
          // les éléments qui défilent eux-mêmes en largeur (sommaire, listes de puces) sont permis
          return r.width && r.right > w + 1 && !e.closest('.secnav, .chips, .tdwx, pre');
        })
        .slice(0, 5)
        .map(e => e.tagName.toLowerCase() + (e.id ? '#' + e.id : e.className ? '.' + e.className : ''));
    }, view);
    assert.deepEqual(trop, [], `${view} déborde`);
  }
});
