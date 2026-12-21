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

test('Échap : ferme une chose à la fois, la fenêtre puis la fiche dessous', async () => {
  const { page } = await ouvrir();
  const ouverts = () =>
    page.evaluate(() => ['#dlgReset', '#sheet'].filter(s => document.querySelector(s).classList.contains('on')));
  await page.evaluate(() => {
    ouvrirFiche(PISTES[0].id);
    $('#dlgReset').classList.add('on');
  });
  await page.keyboard.press('Escape');
  assert.deepEqual(await ouverts(), ['#sheet']);
  await page.keyboard.press('Escape');
  assert.deepEqual(await ouverts(), []);
  await page.close();
});

test('restaurant : « ouvert » suit l’heure de la station, pas le fuseau du téléphone', async () => {
  // 13 h à Tignes, 7 h du matin sur un téléphone resté à l'heure de New York
  const { page } = await ouvrir({ date: '2027-03-22T13:00:00+01:00', timezoneId: 'America/New_York' });
  const texte = await page.evaluate(() => {
    const o = POINTS.find(o => o.t === 'resto' && o.n);
    trouverElement(o.id).op = 'Mo-Su 12:00-14:00';
    ouvrirFiche(o.id);
    return $('#sheetBody').textContent;
  });
  assert.match(texte, /ouvert jusqu’à 14:00/);
  await page.close();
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

test('ResizeObserver : l’avis sans conséquence du navigateur ne donne ni message ni ligne au journal (#77)', async () => {
  const { page, errors } = await ouvrir();
  const r = await page.evaluate(async () => {
    afficherEcran('vMap');
    supprimer(CLE_ERREURS);
    const vue = $('#vMap'),
      attendre = ms => new Promise(res => setTimeout(res, ms));
    let avis = 0;
    window.addEventListener('error', e => /ResizeObserver loop/.test(e.message) && avis++);
    // une sonde au même niveau que la carte, prévenue en même temps, change la hauteur de l'en-tête : la carte
    // change de taille une 2e fois avant que le navigateur ait fini, comme à l'arrivée d'une police
    const sonde = document.createElement('div');
    sonde.style.cssText = 'position:fixed;width:10px;height:10px';
    vue.append(sonde);
    let k = 0;
    new ResizeObserver(() => ($('header').style.paddingTop = (++k % 9) + 6 + 'px')).observe(sonde);
    // sans nombre de tours fixe : l'ordinateur de test peut être lent
    for (let i = 0; i < 200 && avis < 2; i++) {
      sonde.style.width = 11 + (i % 50) + 'px';
      vue.style.paddingBottom = (i % 5) + 1 + 'px';
      await attendre(50);
    }
    const sansSuite = lire(CLE_ERREURS, []).length;
    // une vraie erreur est toujours notée
    window.dispatchEvent(new ErrorEvent('error', { message: 'vraie panne' }));
    return { avis, sansSuite, ensuite: lire(CLE_ERREURS, []).map(e => e.m) };
  });
  await page.close();
  assert.ok(r.avis >= 1, 'l’avis du navigateur a bien été provoqué');
  assert.equal(r.sansSuite, 0);
  assert.deepEqual(r.ensuite, ['vraie panne']);
  assert.deepEqual(errors, []);
});
