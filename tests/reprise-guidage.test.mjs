// L'appli fermée par le téléphone en plein guidage : à la réouverture, il reprend où il en était.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openApp, browser, preparer, pret, server } from './aide.mjs';

preparer();

/** Guidage lancé de la maison à Tignes Le Lac, à mi-chemin. */
async function enRoute(etape) {
  const { page: p, errors } = await openApp(browser, server.url, {
    date: '2027-03-16T10:00:00+01:00',
    serviceWorkers: 'block'
  });
  // le GPS de l'ordinateur ne répond pas : seules comptent les positions du test
  await p.addInitScript(() => (navigator.geolocation.watchPosition = () => 1));
  const avant = await p.evaluate(async etape => {
    navigator.geolocation.watchPosition = () => 1;
    if (etape)
      modifierJournee(j => {
        j.etapes = [
          { v: etape, n: 'Étape', pause: 0, h: null },
          { v: 'v:claret', n: 'Val Claret', pause: 0, h: null }
        ];
      });
    const G = await reseau(),
      src = noeudsDuLieu(G, 'v:daille', true),
      dst = noeudsDuLieu(G, etape || 'v:lac'),
      R = dijkstra(G, src, dst, 600, 3),
      S = resumerTrajet(G, R);
    changerMA_POSITION({ x: S.steps[0].pts[0], y: S.steps[0].pts[1], acc: 8, t: Date.now() });
    afficherTrajet({ title: 'Test → Le Lac', segs: coordonneesTrajet({ G, R }), steps: S.steps, num: true });
    demarrerGuidage(S.steps, { dst, maxr: 3, ...(etape && { etape }) });
    const g = GUIDAGE,
      m = g.cum.findIndex(c => c > g.cum.at(-1) / 2);
    g.i = m;
    changerMA_POSITION({ x: g.P[2 * m], y: g.P[2 * m + 1], acc: 8, t: Date.now() });
    signaler('position');
    await reseau();
    return {
      i: g.i,
      n: g.cum.length,
      dst: [...dst],
      marche: dst.marche?.size,
      trait: $('#gRoute .rt1').getAttribute('d')
    };
  }, etape);
  assert.ok(avant.i > 0);
  return { p, errors, avant };
}
async function rouvrir(p) {
  await p.reload();
  await pret(p);
  await p.evaluate(() => reseau());
}

test('rouverte : même trajet, même endroit, même arrivée ; « Arrêter » est définitif', async () => {
  const { p, errors, avant } = await enRoute();
  await rouvrir(p);
  const apres = await p.evaluate(() => ({
    i: GUIDAGE.i,
    n: GUIDAGE.cum.length,
    dst: [...GUIDAGE.opt.dst],
    marche: GUIDAGE.opt.dst.marche?.size,
    trait: $('#gRoute .rt1').getAttribute('d')
  }));
  assert.deepEqual(apres, avant);
  assert.equal(await p.textContent('#bannerTxt'), 'Test → Le Lac');
  assert.ok(await p.isVisible('#guide'));
  // hors du trajet : le recalcul marche encore
  const recalcul = await p.evaluate(async () => {
    const g = GUIDAGE;
    for (let k = 0; k < 4; k++) {
      changerMA_POSITION({ x: g.P[0], y: g.P[1] - 25, acc: 8, t: Date.now() });
      await suivreGuidage();
    }
    return GUIDAGE !== g && GUIDAGE.opt.dst.length > 0;
  });
  assert.ok(recalcul);
  await p.click('#gX');
  await rouvrir(p);
  assert.equal(await p.evaluate(() => GUIDAGE), null);
  await p.close();
  assert.deepEqual(errors, []);
});

test('étape de « Ma journée » : après la réouverture, l’arrivée propose toujours la suite', async () => {
  const { p, errors } = await enRoute('v:lac');
  await rouvrir(p);
  await p.evaluate(async () => {
    const g = GUIDAGE;
    g.i = g.cum.length - 1;
    changerMA_POSITION({ x: g.P.at(-2), y: g.P.at(-1), acc: 8, t: Date.now() });
    await suivreGuidage();
  });
  await p.waitForFunction(() => /Ensuite : Val Claret/.test($('#ouvUndoT').textContent));
  await p.close();
  assert.deepEqual(errors, []);
});

test('trop vieux ou abîmé : pas de reprise, et l’appli démarre', async () => {
  const { p, errors } = await enRoute();
  const garde = JSON.parse(await p.evaluate(() => localStorage.getItem('tvi3.guidage')));
  await p.evaluate(() => arreterGuidage());
  for (const change of [
    x => ({ ...x, t: x.t - 31 * 60e3 }),
    x => ({ ...x, steps: 'abc' }),
    () => 5,
    x => ({ ...x, steps: [{ lab: 'x', sec: 5, pts: [1, null] }] })
  ]) {
    await p.evaluate(t => localStorage.setItem('tvi3.guidage', t), JSON.stringify(change(garde)));
    await rouvrir(p);
    assert.equal(await p.evaluate(() => GUIDAGE), null);
  }
  // le même, intact : il reprend (le contrôle ci-dessus ne refuse pas tout)
  await p.evaluate(t => localStorage.setItem('tvi3.guidage', t), JSON.stringify(garde));
  await rouvrir(p);
  assert.ok(await p.evaluate(() => !!GUIDAGE));
  await p.close();
  assert.deepEqual(errors, []);
});
