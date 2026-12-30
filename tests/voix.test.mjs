// Guidage à la voix : chaque étape dite une fois, la suivante annoncée avant, l'arrivée et les écarts signalés.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openApp, browser, preparer, pret, server } from './aide.mjs';

preparer();

/** Synthèse vocale remplacée : on note ce qui serait dit. */
const ecouterVoix = () => {
  window.dit = [];
  window.SpeechSynthesisUtterance = class {
    constructor(t) {
      this.text = t;
    }
  };
  Object.defineProperty(window, 'speechSynthesis', {
    configurable: true,
    value: {
      speaking: false,
      pending: false,
      getVoices: () => [],
      cancel() {},
      speak: u => u.volume !== 0 && window.dit.push(u.text)
    }
  });
  navigator.geolocation.watchPosition = () => 1;
};

test('voix : muette par défaut, puis étapes, suite, écart et arrivée, sans se répéter', async () => {
  const { page: p, errors } = await openApp(browser, server.url, {
    date: '2027-03-16T10:00:00+01:00',
    serviceWorkers: 'block'
  });
  await p.addInitScript(ecouterVoix);
  await p.reload();
  await pret(p);
  await p.evaluate(async () => {
    const G = await reseau(),
      dst = noeudsDuLieu(G, 'v:lac'),
      R = dijkstra(G, noeudsDuLieu(G, 'v:daille', true), dst, 600, 3),
      S = resumerTrajet(G, R);
    // sans arrivée (dst) : aucun recalcul quand on s'écarte
    window.guider = () => demarrerGuidage(S.steps, {});
    window.aller = async (k, dx = 0) => {
      const g = GUIDAGE;
      changerMA_POSITION({ x: g.P[2 * k] + dx, y: g.P[2 * k + 1], acc: 8, t: Date.now() });
      await suivreGuidage();
    };
    afficherEcran('vMap');
    guider();
    await aller(0);
  });
  assert.deepEqual(await p.evaluate(() => dit), [], 'rien sans l’avoir demandé');
  await p.click('#gVoix');
  assert.equal(await p.getAttribute('#gVoix', 'aria-pressed'), 'true');
  assert.equal(await p.evaluate(() => JSON.parse(localStorage['tvi3.set']).voix && $('#sVoix').checked), true);
  const r = await p.evaluate(async () => {
    dit.length = 0;
    guider();
    const n = GUIDAGE.cum.length,
      etapes = GUIDAGE.steps.length;
    for (let k = 0; k < n; k++) {
      await aller(k);
      await aller(k);
    }
    const tout = dit.splice(0);
    guider();
    await aller(0);
    dit.length = 0;
    for (let i = 0; i < 4; i++) await aller(0, 90);
    const ecart = dit.splice(0);
    await aller(0);
    return { tout, ecart, retour: dit.splice(0), etapes };
  });
  assert.ok(r.tout.length >= r.etapes, r.tout.join(' | '));
  assert.equal(new Set(r.tout).size, r.tout.length, 'aucune phrase répétée : ' + r.tout.join(' | '));
  assert.ok(r.tout.some(t => /^Prenez /.test(t)) && r.tout.some(t => /[Ss]kiez /.test(t)), r.tout.join(' | '));
  assert.ok(!r.tout.some(t => /[↑↓⟶·]/.test(t)), 'pas de signe lu à voix haute');
  assert.equal(r.tout.at(-1), 'Arrivée. Vous y êtes.');
  assert.deepEqual(r.ecart, ['Vous êtes hors du trajet. Rejoignez le trait orange.']);
  assert.equal(r.retour.length, 1, 'l’étape est redite au retour');
  await p.close();
  assert.deepEqual(errors, []);
});
