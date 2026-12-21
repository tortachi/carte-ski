// Parcours et états de l'interface : zones tactiles, chargements ratés, recherche sans résultat, choix d'un lieu par
// son nom, messages, clavier. Ajouté avec la refonte des points de friction (décembre 2026).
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

test('zones tactiles : 44 px de haut au moins sur tous les écrans (liens dans une phrase exceptés)', async () => {
  const { page } = await ouvrir();
  for (const v of ['vMap', 'vToday', 'vMe', 'vList', 'vSos']) {
    const petits = await page.evaluate(v => {
      afficherEcran(v);
      if (v === 'vToday') modeIdees('J');
      document.querySelectorAll(`#${v} details`).forEach(d => (d.open = true));
      return [
        ...document.querySelectorAll(`#${v} :is(button, select, summary, input:not([type=checkbox], [type=file]))`)
      ]
        .filter(e => e.getClientRects().length && !e.matches('.chipsm, [type=range]'))
        .filter(e => e.getBoundingClientRect().height < 43.5)
        .map(e => `${e.id || e.className || e.tagName} ${Math.round(e.getBoundingClientRect().height)} px`);
    }, v);
    assert.deepEqual(petits, [], v);
  }
  await page.close();
});

test('erreur : annoncée aux lecteurs d’écran, « Réessayer » relance et garde le focus dans la zone', async () => {
  const { page, errors } = await ouvrir();
  const r = await page.evaluate(async () => {
    const zone = document.createElement('div');
    document.body.append(zone);
    let relance = 0;
    reseauAbsent(zone, () => relance++);
    const texte = zone.textContent,
      role = zone.firstElementChild.getAttribute('role');
    zone.querySelector('button').click();
    return { texte, role, relance, focus: document.activeElement === zone };
  });
  assert.match(r.texte, /n'a pas pu se charger[\s\S]*Réessayer/);
  assert.deepEqual([r.role, r.relance, r.focus], ['alert', 1, true]);
  assert.deepEqual(errors, []);
  await page.close();
});

test('retour et dernière descente : graph.json introuvable puis retrouvé', async () => {
  const page = await browser.newPage({ viewport: { width: 390, height: 800 }, serviceWorkers: 'block' });
  await page.context().route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
  await page.clock.setFixedTime(new Date('2027-03-22T14:30:00+01:00'));
  let coupe = true;
  await page.route('**/graph.json', r => (coupe ? r.abort() : r.continue()));
  await page.goto(srv.url);
  await page.waitForSelector('#loading', { state: 'detached' });
  // le départ est la dernière position connue : on la fixe au centre d'un village, puis on affiche la carte
  await page.evaluate(async () => {
    // même module que l'appli (import dynamique) : on accède à ses fonctions sans les exposer aux tests
    const g = await import('./js/carte/geometrie.js'),
      e = await import('./js/etat.js'),
      ecran = await import('./js/aujourdhui/ecran.js');
    const [x, y] = g.centreDe(e.parId[e.REMONTEES[0].id]);
    e.changerMA_POSITION({ x, y, acc: 8, t: Date.now() });
    ecran.afficherAujourdhui();
  });
  await page.waitForSelector('#tdDeadR .etat');
  coupe = false;
  await page.click('#tdDeadR .etat button');
  await page.waitForSelector('#tdDeadR .res');
  await page.close();
});

test('démarrage : data.json introuvable, chaque écran le dit au lieu de charger sans fin', async () => {
  const page = await browser.newPage({ viewport: { width: 390, height: 800 }, serviceWorkers: 'block' });
  await page.context().route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
  await page.route('**/data.json', r => r.abort());
  await page.goto(srv.url);
  await page.waitForSelector('#bootRetry');
  assert.equal(await page.locator('#tdTop .etat, #list .etat').count(), 2);
  await page.close();
});

test('météo : échec sans prévision gardée, la raison et Réessayer sont dans la carte', async () => {
  const { page, errors } = await ouvrir();
  await page.evaluate(async () => {
    afficherEcran('vToday');
    await telechargerMeteo(true);
    $('#tdWx').open = true;
  });
  assert.match(await page.textContent('#tdWx'), /n'a pas pu se charger[\s\S]*Réessayer/);
  assert.deepEqual(errors, []);
  await page.close();
});

test('Chercher : groupes repliés, compteur, et une issue quand rien n’est trouvé', async () => {
  const { page, errors } = await ouvrir();
  await page.evaluate(() => afficherEcran('vMap'));
  await page.click('#srchBtn');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'srchT');
  assert.equal(await page.locator('#list .item:visible').count(), 0);
  await page.click('#list [data-g="p:r"] summary');
  assert.ok((await page.locator('#list .item:visible').count()) > 20);
  // un favori redessine la liste : le groupe reste ouvert
  await page.click('#list [data-g="p:r"] [data-act=fav]');
  assert.ok((await page.locator('#list .item:visible').count()) > 20);
  await page.selectOption('#kind', 'p:v');
  await page.fill('#q', 'sache');
  assert.match(await page.textContent('#list .vide'), /« sache »\s*dans « Vertes »/);
  await page.click('[data-vide=filtre]');
  assert.match(await page.textContent('#listN'), /^\d+ résultats?$/);
  await page.fill('#q', 'zzzz');
  await page.click('[data-vide=texte]');
  assert.equal(await page.inputValue('#q'), '');
  await page.click('#srchBack');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'srchBtn');
  assert.deepEqual(errors, []);
  await page.close();
});

test('trajet : arrivée choisie par son nom, résultat qui suit les changements', async () => {
  const { page, errors } = await ouvrir();
  await page.evaluate(() => {
    afficherEcran('vToday');
    $('#tdItin').open = true;
  });
  await page.click('[data-chercher=to]');
  assert.equal(await page.textContent('#srchT'), "Choisir l'arrivée");
  await page.fill('#q', 'claret');
  await page.click('#list [data-lieu="v:claret"]');
  assert.equal(await page.inputValue('#rTo'), 'v:claret');
  assert.equal(await page.textContent('#srchT'), 'Chercher');
  await page.click('#rGo');
  await page.waitForSelector('#rOut .res');
  const avant = await page.evaluate(() => $('#rOut').textContent);
  // ici l'arrivée est aussi le départ : l'appli affiche l'avertissement « même endroit », pas un trajet
  await page.selectOption('#rTo', 'v:daille');
  // le résultat est recalculé : « Calcul… » puis le nouvel état
  await page.waitForFunction(t => {
    const x = $('#rOut').textContent;
    return x !== t && !x.includes('Calcul');
  }, avant);
  const apres = await page.evaluate(() => $('#rOut').textContent);
  assert.notEqual(apres, avant);
  assert.match(apres, /même endroit/);
  await page.click('#rOpt summary');
  await page.click('#rLvl [data-l="3"]');
  assert.match(await page.textContent('#rOptSum'), /jusqu'aux noires/);
  // loupe puis « Retour » sans choisir : l'arrivée ne change pas
  await page.click('[data-chercher=to]');
  await page.click('#srchBack');
  assert.equal(await page.inputValue('#rTo'), 'v:daille');
  assert.deepEqual(errors, []);
  await page.close();
});

test('clavier : calques, fiche fermée hors du parcours, flèches sur la carte', async () => {
  const { page, errors } = await ouvrir();
  await page.evaluate(() => afficherEcran('vMap'));
  await page.focus('#layBtn');
  await page.keyboard.press('Enter');
  assert.deepEqual(await page.evaluate(() => [document.activeElement.id, $('#layBtn').getAttribute('aria-expanded')]), [
    'layX',
    'true'
  ]);
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => $('#layBtn').getAttribute('aria-expanded') === 'false');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'layBtn');
  await page.evaluate(() => ouvrirFiche(PISTES.find(p => p.n).id));
  await page.waitForTimeout(300);
  await page.click('#sheetX');
  await page.waitForTimeout(300);
  assert.equal(await page.evaluate(() => getComputedStyle($('#sheet')).visibility), 'hidden');
  await page.focus('#map');
  const x = await page.evaluate(() => decalX);
  await page.keyboard.press('ArrowRight');
  assert.ok((await page.evaluate(() => decalX)) < x);
  assert.deepEqual(errors, []);
  await page.close();
});

test('messages : un texte long reste plus longtemps qu’un court, et se ferme à la main', async () => {
  const { page } = await ouvrir();
  const r = await page.evaluate(() => {
    const vrai = window.setTimeout,
      delais = [];
    window.setTimeout = (f, d) => (delais.push(d), 0);
    avertir('Lien copié');
    avertir('x'.repeat(130));
    window.setTimeout = vrai;
    $('#toast button').click();
    return { delais, ferme: $('#toast').hidden };
  });
  assert.equal(r.delais[0], 4000);
  assert.ok(r.delais[1] > 9000);
  assert.ok(r.ferme);
  await page.close();
});

test('trajet : deux calculs qui se chevauchent laissent à l’écran le résultat du dernier', async () => {
  const { page, errors } = await ouvrir();
  await page.evaluate(() => {
    afficherEcran('vToday');
    $('#tdItin').open = true;
    $('#rFrom').value = 'v:daille';
    $('#rTo').value = 'v:claret';
  });
  // résultat de référence : un calcul seul
  await page.evaluate(() => calculerTrajet());
  await page.waitForSelector('#rOut .res');
  const reference = await page.evaluate(() => $('#rOut').textContent);
  // deux calculs lancés l'un après l'autre, sans attendre le premier : celui qui reste à l'écran est le dernier
  const final = await page.evaluate(async () => {
    const premier = calculerTrajet({ ski: true });
    const dernier = calculerTrajet();
    await Promise.all([premier, dernier]);
    return $('#rOut').textContent;
  });
  assert.equal(final, reference);
  assert.deepEqual(errors, []);
  await page.close();
});
