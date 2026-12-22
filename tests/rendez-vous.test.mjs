// Rendez-vous à deux, avec deux téléphones : l'un fixe le lieu et l'heure, l'autre ouvre le lien reçu.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { lancerNavigateur, openApp, pret, serve } from './aide.mjs';

let server, browser;
before(async () => {
  server = await serve();
  browser = await lancerNavigateur();
});
after(async () => {
  await browser?.close();
  server?.close();
});
// le partage de l'iPhone, qui garde ce qu'on lui donne
const espionnerPartage = p =>
  p.evaluate(() =>
    Object.defineProperty(navigator, 'share', { configurable: true, value: async d => void (window.partage = d) })
  );
const placer = (p, x, y, acc = 8) =>
  p.evaluate(
    ([a, b, c]) => {
      changerMA_POSITION({ x: a, y: b, acc: c, t: Date.now() });
      signaler('aujourdhui');
    },
    [x, y, acc]
  );

test('rendez-vous : fixé sur un téléphone, reçu sur l’autre, avec l’heure de départ', async () => {
  const { page: a, errors: e1 } = await openApp(browser, server.url);
  await espionnerPartage(a);
  // un restaurant de piste, loin de Val Claret
  const lieu = await a.evaluate(() => {
    const o = POINTS.filter(q => q.t === 'resto' && q.n && !q.vil).sort((q, r) => q.n.localeCompare(r.n, 'fr'))[0];
    afficherEcran('vMap');
    ouvrirRendezVous(o.id);
    return { n: o.n, x: o.x, y: o.y };
  });
  assert.equal(await a.textContent('#rdvGo'), 'Envoyer le lieu');
  await a.click('#rdvOn');
  await a.fill('#rdvT', '14:30');
  await a.click('#rdvGo');
  await a.waitForFunction(() => window.partage);
  const partage = await a.evaluate(() => window.partage);
  assert.ok(partage.text.includes(`aujourd'hui à 14h30 : ${lieu.n}`), partage.text);
  await a.click('[data-v=vToday]');
  assert.match(await a.textContent('.rdvc'), /dans 4 h/);

  // l'autre téléphone ouvre le lien : même lieu, même heure
  const { page: b, errors: e2 } = await openApp(browser, partage.url);
  await b.evaluate(() => afficherEcran('vToday'));
  assert.ok((await b.textContent('.rdvc')).includes(lieu.n));
  const recu = await b.evaluate(() => RENDEZ_VOUS);
  assert.ok(Math.hypot(recu.x - lieu.x, recu.y - lieu.y) * 10 < 5, 'à moins de 5 m');
  assert.deepEqual([recu.t, recu.d], ['14:30', '2027-03-22']);

  // quand partir : selon la position
  const depart = await b.evaluate(() => projeter(6.9007, 45.4577)); // Val Claret
  await placer(b, ...depart);
  await b.waitForFunction(() => /Partir avant \d\d:\d\d/.test($('#tdRdv').textContent));
  const avant = (await b.textContent('#tdRdv')).match(/Partir avant (\d\d:\d\d)/)[1];
  assert.ok(avant > '10:30' && avant < '14:25', avant);
  // l'heure annoncée est juste : en partant alors (5 min de marge comprise), on arrive à temps
  const arrivee = await b.evaluate(
    async ([hhmm, [x, y]]) => {
      const G = await reseau(),
        m = enMinutes(hhmm) + 5,
        R = dijkstra(G, noeudsDuLieu(G, 'gps:', true), noeudsDuLieu(G, `xy:${x},${y}`), m, REGLAGES.lvl);
      return m + R.t / 60;
    },
    [avant, [recu.x, recu.y]]
  );
  assert.ok(arrivee <= 870 && arrivee > 750, `arrivée ${arrivee} min`);
  await placer(b, ...depart, 1000);
  await b.waitForFunction(() => /trop imprécise/.test($('#tdRdv').textContent));
  await b.clock.setFixedTime(new Date('2027-03-22T14:28:00+01:00'));
  await placer(b, ...depart);
  await b.waitForFunction(() => /prévenez l'autre/.test($('#tdRdv').textContent));
  await placer(b, recu.x, recu.y);
  await b.waitForFunction(() => /Vous y êtes/.test($('#tdRdv').textContent));

  // boutons de la carte
  await b.clock.setFixedTime(new Date('2027-03-22T10:30:00+01:00'));
  await placer(b, ...depart);
  await b.click('.rdvc [data-tact=rdvgo]');
  await b.waitForSelector('#rOut .res');
  await b.click('.rdvc [data-tact=rdvmap]');
  assert.equal(await b.evaluate(() => $('.view.on').id), 'vMap');
  await b.click('[data-v=vToday]');
  await b.click('.rdvc [data-tact=rdvdel]');
  assert.equal(await b.locator('.rdvc').count(), 0);
  await a.close();
  await b.close();
  assert.deepEqual([e1, e2], [[], []]);
});

test('rendez-vous : un lien abîmé ou lointain est ignoré, un rendez-vous passé disparaît', async () => {
  const { page: p, errors } = await openApp(browser, server.url);
  for (const q of [
    'pt=abc&rdv=12:30&d=2027-03-22',
    'pt=48.85,2.35&rdv=12:30&d=2027-03-22',
    'pt=45.45,6.95&rdv=25:99&d=2027-03-22',
    'pt=45.45,6.95&rdv=12:30&d=hier',
    'pt=%&n=%E0&rdv=&d='
  ]) {
    await p.goto(server.url + '?' + q);
    await pret(p);
    assert.equal(await p.evaluate(() => RENDEZ_VOUS), null, q);
  }
  await p.goto(server.url + '?pt=45.45,6.95&n=Midi&rdv=12:30&d=2027-03-22');
  await pret(p);
  const affiche = () => p.evaluate(() => (afficherEcran('vToday'), signaler('aujourdhui'), !!$('.rdvc')));
  assert.equal(await affiche(), true);
  await p.clock.setFixedTime(new Date('2027-03-22T13:31:00+01:00'));
  assert.equal(await affiche(), false);
  await p.close();
  assert.deepEqual(errors, []);
});
