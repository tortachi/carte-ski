// Navettes de la journée : horaires des stations le matin et l'après-midi, service continu, heures creuses.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { browser, openApp, preparer, server } from './aide.mjs';

preparer();
const trajet = async (quand, de, a, mode = 'ski', soir = false) => {
  const { page: p, errors } = await openApp(browser, server.url, {
    date: `2027-03-${quand}:00+01:00`,
    serviceWorkers: 'block'
  });
  const r = await p.evaluate(
    async ([d, v, m, s]) => {
      REGLAGES.mode = m;
      afficherEcran('vToday');
      changerDepart(departParDefaut());
      $('#rFrom').value = d;
      $('#rTo').value = v;
      await calculerTrajet(s ? { soir: true } : undefined);
      return $('#rOut').textContent.replace(/\s+/g, ' ').trim();
    },
    [de, a, mode, soir]
  );
  await p.close();
  assert.deepEqual(errors, []);
  return r;
};

test('tôt le matin : partir maintenant est proposé, sans attendre l’ouverture des remontées', async () => {
  const [tot, tard] = await Promise.all([
    trajet('16T07:40', 'v:claret', 'v:lac'),
    trajet('16T12:00', 'v:claret', 'v:lac')
  ]);
  assert.match(tot, /^Partir maintenant : \d+ min · arrivée 07:55/);
  assert.match(tot, /Départ à 09:00/); // le trajet à l'ouverture reste affiché
  assert.match(tard, /^15 min · arrivée 12:15/); // service continu : durée moyenne, sans heure de départ
  assert.doesNotMatch(tard, /départ \d/);
});

test('Tignes 1800 → Les Brévières à pied : télécabine en journée, navette le matin et le soir', async () => {
  const [midi, matin, soir] = await Promise.all([
    trajet('16T12:00', 'v:1800', 'v:brev', 'pieton'),
    trajet('16T07:40', 'v:1800', 'v:brev', 'pieton'),
    trajet('16T17:20', 'v:1800', 'v:brev', 'pieton', true)
  ]);
  assert.match(midi, /Descente en télécabine TCD8 des Brévières/);
  assert.doesNotMatch(midi, /Navette/);
  assert.match(soir, /départ 17:45, après 25 min d’attente/);
  assert.match(matin, /^Partir maintenant : .*arrivée 08:30/);
});

test('fiche des arrêts en journée : navettes à l’horaire et service continu', async () => {
  const { page: p } = await openApp(browser, server.url, {
    date: '2027-03-16T12:00:00+01:00',
    serviceWorkers: 'block'
  });
  await p.waitForSelector('.transports .arret', { state: 'attached' });
  const t = await p.evaluate(async () => {
    const { arretsNavettes } = await import(new URL('js/trajet/navettes.js', document.baseURI).href);
    const { signaler } = await import(new URL('js/base/evenements.js', document.baseURI).href);
    signaler('fiche', 'arr:' + arretsNavettes(await reseau()).find(a => a.nom === 'Tignes Le Lac').n);
    return $('#sheetBody').textContent.replace(/\s+/g, ' ');
  });
  await p.close();
  assert.match(t, /vers Tignes 1800 : 12:00, 12:30, 13:00 · dernier 02:00/);
  assert.match(t, /vers Val Claret : passages continus jusqu’à 20:30/);
});

test('longue attente à l’arrêt : signalée, avec la durée', async () => {
  const t = await trajet('17T00:05', 'v:lac', 'v:1800', 'ski', true);
  assert.match(t, /départ 02:00 \(le dernier de la nuit\), après 1 h 55 d’attente/);
  assert.match(t, /Longue attente à l’arrêt/);
});
