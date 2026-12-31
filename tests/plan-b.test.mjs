// Dans un vrai navigateur : plan B et marges d'un trajet, restaurants à l'arrivée, forfait, batterie faible.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { errors, page, preparer, ouvrir } from './aide.mjs';
preparer({ avecPage: true });

const calculer = (p, de, vers, dep) =>
  p.evaluate(
    ([a, b, h]) => {
      afficherEcran('vToday');
      ouvrirItineraire();
      $('#rFrom').value = a;
      $('#rTo').value = b;
      changerDepart(h);
      return calculerTrajet();
    },
    [de, vers, dep]
  );

test('trajet : marge des liaisons, puis plan B de chaque remontée, calculé quand on l’ouvre', async () => {
  await calculer(page, 'v:claret', 'v:val', 14 * 60);
  await page.waitForSelector('#rPlanB');
  assert.match(await page.innerText('#rOut .steps'), /Ferme à \d\d:\d\d ·\s+.*de marge/);
  assert.equal(await page.innerHTML('#rPlanBOut'), '');
  await page.click('#rPlanB summary');
  await page.waitForSelector('#rPlanBOut li');
  const n = await page.evaluate(() => margesAffichees(RESEAU, dernierTrajet.R).length);
  assert.equal(await page.locator('#rPlanBOut li').count(), n);
  assert.match(await page.innerText('#rPlanBOut'), /Si .* ferme :[\s\S]*(Arrivée \d\d:\d\d|aucun autre chemin)/);
});
test('manger : ouvert ou non à l’arrivée, et heure de pointe', async () => {
  await page.evaluate(() => {
    afficherEcran('vList');
    changerMA_POSITION({ x: 700, y: 800, acc: 10, t: Date.now(), la: 45.45, lo: 6.95 });
  });
  await page.click('#nearTabs [data-c="manger"]');
  await page.waitForSelector('#nearOut .item, #nearOut .warn');
  const t = await page.innerText('#nearOut');
  assert.match(t, /à votre arrivée|horaires non renseignés/);
});
test('forfait : jours où l’autre station sert, selon la maison', async () => {
  const r = await page.evaluate(() => {
    const j = [
      ['2027-03-15', 'Tignes'],
      ['2027-03-16', "Val d'Isère"],
      ['2027-03-17', "Val d'Isère et Tignes"]
    ];
    return [partagerJours(j, 'daille'), partagerJours(j, 'claret')].map(x => [x.autre, x.avec.length, x.sans.length]);
  });
  assert.deepEqual(r, [
    ['tignes', 2, 1],
    ['val', 2, 1]
  ]);
  await page.evaluate(() => {
    afficherEcran('vMe');
    $('#tdPlan').open = true;
  });
  await page.click('#planForfait summary');
  assert.match(await page.innerText('#planForfait'), /sert \d+ jours? sur \d+/);
});
test('batterie : économie proposée à 20 %, puis rappel du retour à 10 %, une fois chacun', async () => {
  const { page: p, errors: e } = await ouvrir();
  await p.evaluate(async () => {
    const ecoutes = [],
      fausse = { level: 0.5, charging: false, addEventListener: (_, f) => ecoutes.push(f) };
    window.descendre = l => {
      fausse.level = l;
      ecoutes[0]();
    };
    Object.defineProperty(navigator, 'getBattery', { value: () => Promise.resolve(fausse) });
    initialiserBatterie();
    await null;
    await null;
  });
  await p.evaluate(() => window.descendre(0.19));
  assert.match(await p.innerText('#ouvUndoT'), /Batterie à 19 %/);
  await p.click('#ouvUndoB');
  assert.equal(await p.evaluate(() => REGLAGES.eco && $('#sEco').checked), true);
  await p.evaluate(() => window.descendre(0.18));
  assert.ok(await p.isHidden('#ouvUndo'));
  await p.evaluate(() => window.descendre(0.1));
  await p.waitForFunction(() => /Batterie à 10 %/.test(document.body.innerText));
  await p.close();
  assert.deepEqual(e, []);
});
test('aucune erreur dans la page', () => assert.deepEqual(errors, []));
