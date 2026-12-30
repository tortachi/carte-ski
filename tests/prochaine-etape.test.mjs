// Carte « Prochaine étape » en haut d'Aujourd'hui.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { browser, openApp, preparer, pret, server } from './aide.mjs';

preparer();

const JOUR = '2027-03-16';
const LAC = { v: 'v:lac', n: 'Tignes Le Lac', pause: 30, h: null };
async function ouvrir(journee, heure = '09:35') {
  const { page: p, errors } = await openApp(browser, server.url, {
    date: `${JOUR}T${heure}:00+01:00`,
    serviceWorkers: 'block'
  });
  await p.evaluate(
    j => localStorage.setItem('tvi3.journee', j),
    JSON.stringify({ de: 'home:', dep: 545, jour: JOUR, etapes: [LAC], ...journee })
  );
  await p.reload();
  await pret(p);
  await p.evaluate(() => {
    navigator.geolocation.watchPosition = () => 1;
    afficherEcran('vToday');
  });
  return { p, errors };
}
const carte = p => p.textContent('#tdEtape').then(t => t.replace(/\s+/g, ' '));

test('durée et arrivée ; avec une heure voulue, quand partir ; retard annoncé', async () => {
  const { p, errors } = await ouvrir({ etapes: [{ ...LAC, h: 750 }] });
  await p.waitForSelector('#tdEtape .card');
  assert.match(
    await carte(p),
    /Prochaine étape Tignes Le Lac Arrivée vers \d\d:\d\d.*Pour y être à 12:30, partez avant \d\d:\d\d/
  );
  assert.equal(await p.locator('#peGuider').count(), 0, 'pas de guidage sans position');
  // la première position suffit : « Guider » apparaît
  await p.evaluate(() => {
    changerMA_POSITION({ x: 970, y: 900, acc: 8, t: Date.now() });
    signaler('position');
  });
  await p.waitForSelector('#peGuider');
  await p.evaluate(() => {
    const j = lireJournee();
    localStorage.setItem('tvi3.journee', JSON.stringify({ ...j, etapes: [{ ...j.etapes[0], h: 580 }] }));
    signaler('journee');
  });
  await p.waitForFunction(() => /de retard sur 09:40/.test($('#tdEtape').textContent));
  await p.click('#peVoir');
  assert.equal(await p.locator('#jDet[open] #jListe li').count(), 2);
  await p.close();
  assert.deepEqual(errors, []);
});

test('« Guider » part de la position ; après la dernière étape, il reste à rentrer', async () => {
  const { p, errors } = await ouvrir();
  await p.evaluate(() => {
    changerMA_POSITION({ x: 970, y: 900, acc: 8, t: Date.now() });
    signaler('heure-limite');
  });
  await p.click('#peGuider');
  assert.equal(await p.evaluate(() => GUIDAGE.opt.etape), 'v:lac');
  await p.evaluate(() => signaler('guidage-arrive', { etape: 'v:lac' }));
  await p.evaluate(() => afficherEcran('vToday'));
  await p.waitForFunction(() => /Il reste à rentrer/.test($('#tdEtape').textContent));
  assert.match(await carte(p), /Départ prévu à 10:05/);
  // repartir plus tôt que prévu : le retour ne disparaît pas
  await p.click('#peGuider');
  assert.equal(await p.evaluate(() => GUIDAGE.opt.etape), 'home:');
  await p.evaluate(() => signaler('guidage-arrive', { etape: 'home:' }));
  await p.evaluate(() => afficherEcran('vToday'));
  await p.waitForFunction(() => !$('#tdEtape').textContent);
  await p.close();
  assert.deepEqual(errors, []);
});

test('déjà à l’étape : « Vous y êtes », et l’étape est faite', async () => {
  const { p, errors } = await ouvrir();
  await p.evaluate(async () => {
    const i = REMONTEES.findIndex(l => l.n === 'Grande Motte'),
      G = await reseau(),
      n = G.lift[i][1];
    changerMA_POSITION({ x: G.X[2 * n], y: G.X[2 * n + 1], acc: 8, t: Date.now() });
    modifierJournee(j => j.etapes.unshift({ v: 'lt:' + REMONTEES[i].id, n: 'Grande Motte', pause: 0, h: null }));
  });
  await p.waitForFunction(() => /Grande Motte Vous y êtes/.test($('#tdEtape').textContent.replace(/\s+/g, ' ')));
  await p.click('#peGuider');
  await p.waitForFunction(() => lireJournee().etapes.length === 1);
  assert.equal(await p.evaluate(() => !!GUIDAGE), false);
  assert.match(await p.textContent('#ouvUndoT'), /Ensuite : Tignes Le Lac/);
  await p.close();
  assert.deepEqual(errors, []);
});

test('hors du trajet : le nouveau garde la préférence, sauf « Plus de descente »', async () => {
  const { p, errors } = await ouvrir({ etapes: [] });
  const vus = await p.evaluate(async () => {
    const G = await reseau(),
      ici = { x: 970, y: 900, acc: 8 },
      bas = noeudsDuLieu(G, 'v:lac'),
      R = dijkstra(G, noeudsDuLieu(G, 'home:', true), bas, 600, 3),
      S = resumerTrajet(G, R),
      res = {};
    for (const gout of ['rapide', 'remontees', 'descente']) {
      changerMA_POSITION({ ...ici, t: Date.now() });
      demarrerGuidage(S.steps, { dst: bas, maxr: 3, gout });
      changerMA_POSITION({ x: 1400, y: 700, acc: 8, t: Date.now() });
      for (let k = 0; k < 4; k++) await suivreGuidage();
      res[gout] = [GUIDAGE.opt.gout, JSON.stringify(GUIDAGE.P)];
      arreterGuidage();
    }
    return res;
  });
  assert.equal(vus.remontees[0], 'remontees');
  assert.equal(vus.descente[1], vus.rapide[1]);
  await p.close();
  assert.deepEqual(errors, []);
});

test('ni la journée d’hier, ni celle de demain, ni le soir', async () => {
  for (const [journee, heure] of [
    [{ jour: '2027-03-15' }, '09:35'],
    [{ jour: undefined }, '09:35'],
    [{ jour: '2027-03-17' }, '09:35'],
    [{ etapes: [] }, '09:35'],
    [{}, '20:30']
  ]) {
    const { p, errors } = await ouvrir(journee, heure);
    await p.evaluate(() => reseau().then(() => new Promise(r => setTimeout(r, 200))));
    assert.equal(await carte(p), '', JSON.stringify(journee) + heure);
    await p.close();
    assert.deepEqual(errors, []);
  }
});

test('journée préparée le soir : elle est pour demain', async () => {
  const { p, errors } = await ouvrir({ etapes: [] }, '20:30');
  await p.evaluate(() => choisirLieuDepuis('etape', REMONTEES.find(l => l.n === 'Grande Motte').id));
  assert.equal(await p.evaluate(() => lireJournee().jour), '2027-03-17');
  await p.close();
  assert.deepEqual(errors, []);
});
