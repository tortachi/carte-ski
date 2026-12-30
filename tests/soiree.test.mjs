// La soirée : fiches des arrêts de navette, retour à la maison, rendez-vous et alerte après la fermeture des remontées.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { browser, openApp, preparer, pret, server } from './aide.mjs';

preparer();
// À Val Claret le mardi 16 mars à l'heure donnée, maison au Lac ; diner : heure d'un rendez-vous au Lavachet
const auClaret = async (heure, diner) => {
  const r = await openApp(browser, server.url, { date: `2027-03-16T${heure}:00+01:00`, serviceWorkers: 'block' });
  const { page: p } = r;
  if (diner) {
    await p.evaluate(async t => {
      const G = await reseau(),
        n = noeudsDuLieu(G, 'v:lavachet')[0];
      const rdv = { id: 'sh1_1', x: G.X[2 * n], y: G.X[2 * n + 1], n: 'Dîner', d: '2027-03-16', t };
      localStorage.setItem('tvi3.rdv', JSON.stringify(rdv));
    }, diner);
    await p.reload();
    await pret(p);
  }
  await p.evaluate(async () => {
    navigator.geolocation.watchPosition = () => 1;
    REGLAGES.home = 'lac';
    const G = await reseau(),
      n = noeudsDuLieu(G, 'v:claret')[0];
    MA_POSITION = { x: G.X[2 * n] + 3, y: G.X[2 * n + 1] + 3, acc: 10, t: Date.now() };
    afficherEcran('vMap');
    afficherEcran('vToday');
  });
  return r;
};
const texte = (p, sel) => p.evaluate(s => $(s)?.textContent.replace(/\s+/g, ' ').trim() ?? '', sel);
const attendre = (p, sel, motif) =>
  p.waitForFunction(
    ([s, m]) => new RegExp(m).test(document.querySelector(s)?.textContent.replace(/\s+/g, ' ') || ''),
    [sel, motif],
    { timeout: 8000 }
  );

test('fiche d’un arrêt : prochains départs, service continu et dernier de la nuit', async () => {
  const fiche = async (heure, ouvrirId) => {
    const { page: p, errors } = await openApp(browser, server.url, { date: `2027-03-16T${heure}:00+01:00` });
    await p.waitForSelector('.transports .arret', { state: 'attached' });
    await p.evaluate(async nom => {
      const { arretsNavettes } = await import(new URL('js/trajet/navettes.js', document.baseURI).href);
      const { signaler } = await import(new URL('js/base/evenements.js', document.baseURI).href);
      const a = arretsNavettes(await reseau()).find(x => x.nom === nom);
      signaler('fiche', 'arr:' + a.n);
    }, ouvrirId);
    const t = await texte(p, '#sheetBody');
    await p.close();
    assert.deepEqual(errors, []);
    return t;
  };
  const [jour, soir, tard, incomplet] = await Promise.all([
    fiche('11:00', 'Tignes 1800'),
    fiche('19:30', 'Val Claret'),
    fiche('22:10', 'Tignes Le Lac'),
    fiche('22:10', 'Tignes 1800')
  ]);
  assert.match(jour, /Train violet vers La Daille \(Funival\) : 11:00, 14:30, 16:35 · dernier 18:30/);
  assert.match(soir, /vers Tignes Le Lac : passages continus jusqu’à 20:30 · dernier 05:45/);
  assert.match(tard, /vers Val Claret : 22:20, 22:35, 22:50 · dernier 05:35/);
  // l'affiche montre d'autres départs : ne pas dire qu'il n'y en a plus
  assert.match(incomplet, /vers Tignes Le Lac : départs suivants à voir à l’arrêt/);
  assert.match(incomplet, /Train violet vers La Daille \(Funival\) : plus de départ/);
});

test('le soir au village : retour en navette annoncé, trajet immédiat, pas d’alerte de retour', async () => {
  const [{ page: p, errors }, { page: q, errors: e2 }] = await Promise.all([auClaret('22:10'), auClaret('18:35')]);
  await attendre(p, '#tdDeadR', 'En navette, arrivée 22:25');
  assert.doesNotMatch(await texte(p, '#tdDeadR'), /ratée/);
  await p.evaluate(() => document.querySelector('[data-tact=homego]').click());
  await attendre(p, '#rOut', 'départ 22:15');
  assert.doesNotMatch(await texte(p, '#rOut'), /demain/);
  // 18 h 35 : l'ancienne heure limite (18 h 54) déclenchait l'alerte alors que des navettes roulent toute la nuit
  await q.evaluate(() => verifierRetour(true));
  assert.equal(await texte(q, '#retPill'), 'Retour : navettes, le soir aussi');
  assert.equal(await q.evaluate(() => $('#retAlert').hidden), true);
  await Promise.all([p.close(), q.close()]);
  assert.deepEqual([...errors, ...e2], []);
});

test('en haut des pistes, l’heure limite du retour reste affichée', async () => {
  const { page: p, errors } = await auClaret('14:00');
  await p.evaluate(async () => {
    const G = await reseau(),
      i = REMONTEES.findIndex(l => l.n === 'Tovière'),
      n = G.lift[i][1];
    REGLAGES.home = 'val';
    MA_POSITION = { x: G.X[2 * n], y: G.X[2 * n + 1], acc: 10, t: Date.now() };
    await calculerHeureLimite();
  });
  assert.doesNotMatch(await texte(p, '#tdDeadR'), /navettes ramènent/);
  await p.close();
  assert.deepEqual(errors, []);
});

test('rendez-vous du soir : heure de départ calée sur les navettes, itinéraire immédiat', async () => {
  const [{ page: p, errors }, { page: q, errors: e2 }] = await Promise.all([
    auClaret('22:10', '23:15'),
    auClaret('22:10', '22:20')
  ]);
  // dernière navette utile : 23:00 à Val Claret, moins 5 min de marge et 1 min de marche
  await attendre(p, '#tdRdv', 'Partir avant 22:5[1-5]');
  await attendre(q, '#tdRdv', 'arrivée vers 22:30 : prévenez');
  await p.evaluate(() => document.querySelector('[data-tact=rdvgo]').click());
  await attendre(p, '#rOut', 'Val Claret → Le Lavachet.*départ 22:15');
  await Promise.all([p.close(), q.close()]);
  assert.deepEqual([...errors, ...e2], []);
});

test('rendez-vous créé le soir : l’heure proposée n’est pas déjà passée', async () => {
  const { page: p } = await openApp(browser, server.url, { date: '2027-03-16T18:30:00+01:00' });
  const h = await p.evaluate(() => {
    ouvrirRendezVous(PISTES[0].id);
    return $('#rdvT').value;
  });
  await p.close();
  assert.equal(h, '19:15');
});
