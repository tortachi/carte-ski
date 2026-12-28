// Dans un vrai navigateur (Chromium ou WebKit, voir tests/aide.mjs) : réglages, sauvegarde, stockage sur le téléphone.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { lancerNavigateur, openApp, pret, serve } from './aide.mjs';

let server, browser, page, errors;
before(async () => {
  server = await serve();
  browser = await lancerNavigateur();
  ({ page, errors } = await openApp(browser, server.url));
});
after(async () => {
  await browser?.close();
  server?.close();
});

test('réglages : les dates du séjour se changent et sont gardées', async () => {
  // « Réglages » est replié à l'ouverture : on l'ouvre comme le fait le bouton du haut
  await page.evaluate(() => {
    afficherEcran('vMe');
    document.querySelector('#sReg > details').open = true;
  });
  await page.fill('#sFrom', '2027-02-27');
  await page.fill('#sTo', '2027-03-06');
  await page.locator('#sTo').dispatchEvent('change');
  const r = await page.evaluate(() => ({
    stay: { ...SEJOUR },
    saved: JSON.parse(localStorage.getItem('tvi3.set')),
    label: document.getElementById('stayLbl').textContent,
    days: joursSejour().length
  }));
  assert.deepEqual(r.stay, { from: '2027-02-27', to: '2027-03-06', aSaisir: false });
  assert.equal(r.saved.from, '2027-02-27');
  assert.equal(r.label, 'Du 27 février au 6 mars.');
  assert.equal(r.days, 8);
  // un dernier jour avant le premier est refusé
  await page.fill('#sTo', '2027-02-01');
  await page.locator('#sTo').dispatchEvent('change');
  assert.equal(await page.evaluate(() => SEJOUR.to), '2027-03-06');
  assert.deepEqual(errors, []);
});

test('sauvegarde : un fichier étranger est refusé, une vraie sauvegarde est reconnue', async () => {
  const r = await page.evaluate(async () => {
    const f = (o, n = 's.json') => new File([JSON.stringify(o)], n, { type: 'application/json' });
    await choisirSauvegarde(f({ hello: 1 }));
    const refused = !document.getElementById('dlgBk').classList.contains('on');
    await choisirSauvegarde(
      f({ app: 'carte-ski', v: 1, data: { 'tvi3.done': '["p:chardons"]', 'autre.cle': '1', 'tvi3.x<y': '1' } })
    );
    const opened = document.getElementById('dlgBk').classList.contains('on');
    const kept = Object.keys(sauvegardeEnAttente || {});
    document.getElementById('bkCancel').click();
    return { refused, opened, kept };
  });
  assert.ok(r.refused);
  assert.ok(r.opened);
  assert.deepEqual(r.kept, ['tvi3.done'], 'seules les clés de l’appli sont importées');
});

test('sauvegarde : si la mémoire sature pendant un import « Remplacer », rien n’est perdu', async () => {
  const before = await page.evaluate(() => {
    localStorage.setItem('tvi3.done', '["p:chardons"]');
    localStorage.setItem('tvi3.pois', '[{"id":"m1","n":"Chez nous","t":"rdv","x":1,"y":2}]');
    // mémoire pleine simulée : toute écriture de la sauvegarde importée échoue
    window.__vraiSetItem = Storage.prototype.setItem;
    window.__plein = true;
    Storage.prototype.setItem = function (k, v) {
      if (window.__plein && k === 'tvi3.fav') throw new DOMException('plein', 'QuotaExceededError');
      return window.__vraiSetItem.call(this, k, v);
    };
    return { done: localStorage.getItem('tvi3.done'), pois: localStorage.getItem('tvi3.pois') };
  });
  // import réel : le fichier passe par le champ #bkFile, puis « Remplacer »
  await page.setInputFiles('#bkFile', {
    name: 'sauvegarde.json',
    mimeType: 'application/json',
    buffer: Buffer.from(
      JSON.stringify({ app: 'carte-ski', v: 1, data: { 'tvi3.done': '["p:autre"]', 'tvi3.fav': '["p:x"]' } })
    )
  });
  await page.waitForFunction(() => document.getElementById('dlgBk').classList.contains('on'));
  await page.click('#bkRepl');
  const after = await page.evaluate(() => {
    window.__plein = false;
    Storage.prototype.setItem = window.__vraiSetItem;
    return { done: localStorage.getItem('tvi3.done'), pois: localStorage.getItem('tvi3.pois') };
  });
  assert.deepEqual(after, before);
  assert.deepEqual(errors, []);
});

test('sauvegarde : « Partager ma sauvegarde » ouvre la feuille de partage avec le fichier, ou dit pourquoi non', async () => {
  const r = await page.evaluate(async () => {
    const d = navigator.canShare,
      s = navigator.share;
    const sansPartage = (() => {
      Object.defineProperty(navigator, 'canShare', { value: () => false, configurable: true });
      $('#bkShare').click();
      return $('#toast').textContent;
    })();
    const envoyes = [];
    Object.defineProperty(navigator, 'canShare', { value: () => true, configurable: true });
    Object.defineProperty(navigator, 'share', {
      value: async o => envoyes.push(o.files.map(f => f.name)),
      configurable: true
    });
    await new Promise(res => {
      $('#bkShare').click();
      setTimeout(res, 300);
    });
    Object.defineProperty(navigator, 'canShare', { value: d, configurable: true });
    Object.defineProperty(navigator, 'share', { value: s, configurable: true });
    return { sansPartage, envoyes };
  });
  assert.match(r.sansPartage, /ne permet pas de partager/);
  assert.equal(r.envoyes.length, 1);
  assert.match(r.envoyes[0][0], /^carte-ski-sauvegarde-\d{4}-\d{2}-\d{2}\.json$/);
});

test('« Tout effacer » efface aussi dates, traces et anciennes données, mais garde les réglages', async () => {
  await page.evaluate(() => {
    localStorage.setItem('tvi3.doneAt', '{"p:chardons":"2027-03-21"}');
    ecrireBrut('tvi3.trk.2027-03-21', '[[36000,1,2,5]]');
    localStorage.setItem('tvi2.done', '["p:chardons"]');
    localStorage.setItem('tvi3.done', '["p:chardons"]');
    document.getElementById('reset').click();
  });
  await Promise.all([
    page.waitForEvent('load'),
    page.evaluate(() => document.querySelector('#fReset button[type=submit]').click())
  ]);
  await page.waitForFunction(() => typeof PISTES !== 'undefined' && PISTES.length);
  const r = await page.evaluate(() => ({
    keys: cles().filter(k => /doneAt|trk|tvi2/.test(k)),
    stored: localStorage.getItem('tvi3.done'),
    set: !!localStorage.getItem('tvi3.set'),
    done: faites.size
  }));
  assert.deepEqual(r.keys, []);
  assert.ok(r.set, 'réglages gardés');
  assert.equal(r.done, 0);
  assert.equal(r.stored, '[]');
  assert.deepEqual(errors, []);
});

test('dates : un jour qui n’existe pas est refusé', async () => {
  const r = await page.evaluate(() =>
    ['2027-02-28', '2028-02-29', '2027-02-29', '2027-02-30', '2027-04-31', '2027-13-01', '27-03-01'].map(estJour)
  );
  assert.deepEqual(r, [true, true, false, false, false, false, false]);
});

test('place mémoire : affichée dans Séjour › Sauvegarde, en alerte au-delà de 80 %', async () => {
  const { page: p } = await openApp(browser, server.url);
  const r = await p.evaluate(() => {
    afficherEcran('vMe');
    const normal = document.getElementById('bkMem').textContent;
    localStorage.setItem('tvi3.essai', 'x'.repeat(4.2e6));
    afficherPlace();
    const full = document.getElementById('bkMem').textContent;
    localStorage.removeItem('tvi3.essai');
    return { normal, full };
  });
  await p.close();
  assert.match(r.normal, /Mo sur environ 5 Mo \(\d+ %\)\.$/);
  assert.match(r.full, /Presque plein/);
});

test('stockage : traces GPS et météo dans IndexedDB, déplacées depuis localStorage, gardées au redémarrage', async () => {
  const { page: p, errors: errs } = await openApp(browser, server.url);
  // une ancienne version avait rangé une trace dans localStorage
  await p.evaluate(() => localStorage.setItem('tvi3.trk.2027-03-19', '[[36000,1,2,5]]'));
  await p.reload();
  await p.waitForFunction(() => typeof PISTES !== 'undefined' && PISTES.length);
  const r = await p.evaluate(async () => {
    const lu = (k, v) =>
      new Promise(res => {
        const o = indexedDB.open('carte-ski', 1);
        o.onsuccess = () => {
          const q = o.result.transaction('kv').objectStore('kv').get(k);
          q.onsuccess = () => res(q.result ?? v);
        };
      });
    ecrire('tvi3.trk.2027-03-18', [[1, 2, 3, 4]]);
    await new Promise(res => setTimeout(res, 100));
    return {
      ls: localStorage.getItem('tvi3.trk.2027-03-19'),
      idb: await lu('tvi3.trk.2027-03-19', null),
      jours: joursAvecTrace(),
      ecrit: await lu('tvi3.trk.2027-03-18', null)
    };
  });
  await p.reload();
  await p.waitForFunction(() => typeof PISTES !== 'undefined' && PISTES.length);
  const apres = await p.evaluate(() => lire('tvi3.trk.2027-03-18', null));
  await p.close();
  assert.equal(r.ls, null, 'plus dans localStorage');
  assert.equal(r.idb, '[[36000,1,2,5]]', 'déplacée dans IndexedDB');
  assert.deepEqual(r.jours, ['2027-03-19', '2027-03-18']);
  assert.equal(r.ecrit, '[[1,2,3,4]]');
  assert.deepEqual(apres, [[1, 2, 3, 4]], 'relue au démarrage suivant');
  assert.deepEqual(errs, []);
});

test('maison : celle proposée par une ancienne version est gardée sur le téléphone', async () => {
  const { page: p } = await openApp(browser, server.url);
  await p.evaluate(() => {
    localStorage.setItem('tvi3.maisonSaison', JSON.stringify('aqua'));
    localStorage.setItem('tvi3.set', JSON.stringify({ lvl: 3 }));
  });
  await p.reload();
  await pret(p);
  const r = await p.evaluate(() => [REGLAGES.home, JSON.parse(localStorage.getItem('tvi3.set')).home]);
  assert.deepEqual(r, ['aqua', 'aqua']);
  await p.close();
});
