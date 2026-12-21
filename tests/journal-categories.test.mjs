// Dans un vrai navigateur : le journal des erreurs range chaque erreur par catégorie et note la version de l'appli.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { lancerNavigateur, openApp, serve } from './aide.mjs';

let server, browser;
before(async () => {
  server = await serve();
  browser = await lancerNavigateur();
});
after(async () => {
  await browser?.close();
  await server?.close();
});

test('journal : catégorie déduite du fichier, version notée, position jamais notée', async () => {
  const { page: p } = await openApp(browser, server.url);
  const r = await p.evaluate(async () => {
    const E = await import('/js/base/erreurs.js');
    localStorage.removeItem('tvi3.err');
    E.direVersion('abc1234');
    return {
      gps: E.categorieDuFichier('https://x.test/js/gps/suivi.js'),
      meteo: E.categorieDuFichier('https://x.test/js/meteo/meteo.js'),
      sw: E.categorieDuFichier('https://x.test/sw.js'),
      inconnu: E.categorieDuFichier('https://x.test/js/carte/fiche.js')
    };
  });
  assert.equal(r.gps, 'GPS');
  assert.equal(r.meteo, 'météo');
  assert.equal(r.sw, 'service worker');
  assert.equal(r.inconnu, 'autre');

  const e = await p.evaluate(async () => {
    const E = await import('/js/base/erreurs.js');
    E.noterErreur('essai catégorie', 'test.js', true, 'stockage');
    E.noterErreur('catégorie inventée', 'test.js', true, 'n’importe quoi');
    const a = JSON.parse(localStorage.getItem('tvi3.err'));
    return a.slice(-2);
  });
  await p.close();
  assert.equal(e[0].c, 'stockage');
  assert.equal(e[0].v, 'abc1234');
  assert.equal(e[1].c, 'autre', 'une catégorie inconnue retombe sur « autre »');
  assert.deepEqual(Object.keys(e[0]).sort(), ['c', 'm', 't', 'v', 'w']);
});
