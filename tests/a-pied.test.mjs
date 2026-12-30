// Marche dans le village : « Le plus proche », et trajets quand les remontées sont fermées (matin, soir, nuit).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { browser, openApp, preparer, server } from './aide.mjs';

preparer();
// Position (décalée de dx unités de 10 m) près des remontées d'un village, ou en haut de l'une d'elles
const ouvrir = async (quand, ou, dx = 0.3) => {
  const r = await openApp(browser, server.url, { date: `2027-03-${quand}:00+01:00`, serviceWorkers: 'block' });
  await r.page.evaluate(
    async ([v, d]) => {
      navigator.geolocation.watchPosition = () => 1;
      const G = await reseau(),
        i = REMONTEES.findIndex(l => l.n === v),
        n = i < 0 ? noeudsDuLieu(G, v)[0] : G.lift[i][1];
      MA_POSITION = { x: G.X[2 * n] + d, y: G.X[2 * n + 1], acc: 10, t: Date.now() };
    },
    [ou, dx]
  );
  return r;
};
const proches = (p, categorie) =>
  p.evaluate(async c => {
    const m = await import(new URL('js/ski/plus-proche.js', document.baseURI).href);
    m.changerCategorieProche(c);
    await m.afficherPlusProches();
    return $('#nearOut').textContent.replace(/\s+/g, ' ');
  }, categorie);
const fermer = async ({ page, errors }) => {
  await page.close();
  assert.deepEqual(errors, []);
};

test('pharmacie du village : à pied à toute heure, jamais par un tapis de ski', async () => {
  await Promise.all(
    ['16T07:30', '16T12:00', '16T21:00'].map(async quand => {
      const r = await ouvrir(quand, 'v:claret');
      assert.match(await proches(r.page, 'sante'), /Pharmacie du Val Claret≈ [5-9] min à pied/, quand);
      await fermer(r);
    })
  );
});

test('le soir : « Le plus proche » en navette et à pied, sans piste ; « Y aller » part maintenant', async () => {
  const [r, haut] = await Promise.all([ouvrir('16T21:00', 'v:claret'), ouvrir('16T21:00', 'Tovière')]);
  const t = await proches(r.page, 'sante');
  assert.match(t, /remontées fermées à cette heure/);
  assert.doesNotMatch(t, /Solaise/); // plus de train : pas d'autre vallée
  await r.page.evaluate(() => document.querySelector('#nearOut .item:nth-of-type(2) [data-tact=neargo]').click());
  await r.page.waitForSelector('#rOut .steps', { state: 'attached' });
  const etapes = await r.page.evaluate(() => $('#rOut .steps').textContent.replace(/\s+/g, ' '));
  assert.match(etapes, /Val Claret → Tignes Le Lac, départ 21:15.*À pied jusqu’à l’arrivée/);
  // en haut des pistes la nuit : rien, plutôt qu'une descente dans le noir
  assert.match(await proches(haut.page, 'manger'), /Rien d’accessible à pied ou en navette/);
  await Promise.all([fermer(r), fermer(haut)]);
});

test('le soir à 300 m de l’arrêt : la marche compte, pour le retour comme pour l’heure d’arrivée', async () => {
  const r = await ouvrir('16T22:10', 'v:claret', -30);
  const { t, marche, somme } = await r.page.evaluate(async () => {
    REGLAGES.home = 'lac';
    const { retourDeNuit } = await import(new URL('js/trajet/navettes.js', document.baseURI).href);
    const { resumerTrajet } = await import(new URL('js/trajet/etapes.js', document.baseURI).href);
    const G = await reseau(),
      R = retourDeNuit(G, noeudsDuLieu(G, 'gps:', true), noeudsDuLieu(G, 'home:')),
      S = resumerTrajet(G, R);
    return { t: R.t, marche: S.steps[0].lab, somme: S.steps.reduce((a, s) => a + s.sec, 0) };
  });
  assert.equal(marche, 'À pied jusqu’à l’arrêt');
  // navette de 22:15 ratée à pied : celle de 22:30, arrivée 22:40
  assert.ok(t >= 25 * 60, `trajet de ${t} s`);
  assert.ok(Math.abs(somme - t) < 60, 'les étapes font le total');
  await fermer(r);
});
