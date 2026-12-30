// Écran noir pendant l'enregistrement : la trace continue, la poche n'appuie sur rien, et l'écran se rallume quand il faut.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { browser, openApp, preparer, pret, server } from './aide.mjs';

preparer();

const heure = h => new Date(`2027-03-22T${h}:00+01:00`);
async function enTrace() {
  const { page: p, errors } = await openApp(browser, server.url, { date: '2027-03-22T15:20:00+01:00' });
  await p.evaluate(() => {
    Object.defineProperty(navigator.geolocation, 'watchPosition', {
      configurable: true,
      value: (recue, erreur) => ((window.gps = { recue, erreur }), 1)
    });
    let n = 0;
    window.capter = () => {
      const [longitude, latitude] = deprojeter(5000 / 10 + n++, 400);
      gps.recue({ coords: { latitude, longitude, accuracy: 6 }, timestamp: Date.now() });
    };
    afficherEcran('vMap');
  });
  return { p, errors };
}
const noir = p => p.evaluate(() => $('#noir').classList.contains('on'));
const eteint = p => p.waitForFunction(() => !$('#noir').classList.contains('on'));
const centre = async (p, id) => {
  // mesuré dans la page : boundingBox() rend null à la moindre erreur interne du navigateur, même bouton visible
  await p.locator(id).waitFor({ state: 'visible' });
  const b = await p.evaluate(i => {
    const { x, y, width, height } = document.querySelector(i).getBoundingClientRect();
    return { x, y, width, height };
  }, id);
  return [b.x + b.width / 2, b.y + b.height / 2];
};

test('écran noir : proposé pendant la trace seulement, tout est caché et la trace continue', async () => {
  const { p, errors } = await enTrace();
  assert.equal(await p.isVisible('#noirBtn'), false);
  await p.click('#trkMap');
  assert.equal(await p.isVisible('#noirBtn'), true);
  await p.evaluate(() => capter());
  await p.click('#noirBtn');
  assert.equal(await noir(p), true);
  assert.equal(await p.isVisible('#map'), false);
  assert.equal(await p.isVisible('#tabs'), false);
  await p.waitForFunction(() => document.querySelector('meta[name="theme-color"]').content === '#000000');
  assert.match(await p.textContent('#noirEtat'), /Trace en cours/);
  assert.match(await p.textContent('#noirHeure'), /15:20/);

  const avant = await p.evaluate(() => lireTrace(aujourdhui()).length);
  await p.clock.setFixedTime(heure('15:21'));
  await p.evaluate(() => capter());
  assert.equal(await p.evaluate(() => lireTrace(aujourdhui()).length), avant + 1);

  // GPS perdu : c'est dit, au lieu de laisser croire que la trace avance
  await p.clock.setFixedTime(heure('15:26'));
  await p.waitForFunction(() => /Pas de GPS depuis 5 min/.test($('#noirEtat').textContent), null, { timeout: 15000 });
  await p.close();
  assert.deepEqual(errors, []);
});

test('écran noir : un appui bref ne fait rien, un appui maintenu rallume', async () => {
  const { p, errors } = await enTrace();
  await p.click('#trkMap');
  await p.click('#noirBtn');
  await p.waitForFunction(() => document.querySelector('meta[name="theme-color"]').content === '#000000');
  const [x, y] = await centre(p, '#noirX');
  await p.mouse.click(x, y);
  await p.mouse.click(30, 30);
  // appui maintenu ailleurs que sur le bouton, puis doigt qui glisse hors du bouton
  await p.mouse.move(30, 60);
  await p.mouse.down();
  await p.waitForTimeout(1800);
  await p.mouse.up();
  await p.mouse.move(x, y);
  await p.mouse.down();
  await p.waitForTimeout(300);
  await p.mouse.move(30, 60);
  await p.waitForTimeout(1600);
  await p.mouse.up();
  assert.equal(await noir(p), true);

  await p.mouse.move(x, y);
  await p.mouse.down();
  await eteint(p);
  await p.mouse.up();
  assert.equal(await p.isVisible('#map'), true);
  assert.match(await p.textContent('#trkMap'), /Arrêter la trace/); // l'enregistrement n'a pas été touché
  await p.waitForFunction(() => document.querySelector('meta[name="theme-color"]').content === '#0e4a5c');

  // clavier et lecteur d'écran : une simple validation suffit ; Échap aussi
  await p.click('#noirBtn');
  await p.focus('#noirX');
  await p.keyboard.press('Enter');
  await eteint(p);
  await p.click('#noirBtn');
  await p.keyboard.press('Escape');
  await eteint(p);
  await p.close();
  assert.deepEqual(errors, []);
});

test('écran noir : l’alerte de retour et le refus du GPS rallument l’écran', async () => {
  const { p, errors } = await enTrace();
  await p.click('#trkMap');
  await p.click('#noirBtn');
  await p.evaluate(() => alerteRetour(15, 'Retour : partir avant 15:47'));
  await eteint(p);
  assert.equal(await p.isVisible('#retAlert'), true);
  await p.click('#retAOk');
  await p.click('#noirBtn');
  await p.evaluate(() => gps.erreur({ code: 1 }));
  await eteint(p);
  assert.equal(await p.isVisible('#noirBtn'), false);
  await p.close();
  assert.deepEqual(errors, []);
});

test('écran noir : SOS s’ouvre directement, par un appui maintenu seulement', async () => {
  const { p, errors } = await enTrace();
  await p.click('#trkMap');
  for (const [width, height] of [
    [320, 568],
    [667, 375]
  ]) {
    await p.setViewportSize({ width, height });
    await p.evaluate(() => afficherEcran('vMap'));
    await p.click('#noirBtn');
    const [x, y] = await centre(p, '#noirSos');
    const bas = await p.evaluate(() => $('#noirSos').getBoundingClientRect().bottom);
    assert.ok(bas <= height, 'bouton entier à l’écran');
    await p.mouse.click(x, y);
    assert.equal(await noir(p), true);
    await p.mouse.move(x, y);
    await p.mouse.down();
    await eteint(p);
    await p.mouse.up();
    assert.equal(await p.isVisible('#vSos'), true);
    assert.equal(await p.evaluate(() => ENREGISTREMENT), true); // la trace continue
  }
  await p.close();
  assert.deepEqual(errors, []);
});

test('écran noir : revient si Safari recharge l’appli, mais pas après avoir été rallumé', async () => {
  const { p, errors } = await enTrace();
  // la puce GPS simulée survit aux rechargements
  await p.addInitScript(() =>
    Object.defineProperty(navigator.geolocation, 'watchPosition', { configurable: true, value: () => 1 })
  );
  await p.click('#trkMap');
  await p.click('#noirBtn');
  await p.waitForFunction(() => sessionStorage.getItem('tvi3.noir') === '1');
  for (const fois of [1, 2]) {
    await p.reload();
    await pret(p);
    await p.waitForFunction(() => $('#noir').classList.contains('on'), null, { timeout: 5000 });
    assert.equal(await p.evaluate(() => ENREGISTREMENT), true, `rechargement ${fois}`);
    await p.waitForFunction(() => sessionStorage.getItem('tvi3.noir') === '1');
  }
  await p.keyboard.press('Escape');
  await p.waitForFunction(() => !sessionStorage.getItem('tvi3.noir'));
  await p.reload();
  await pret(p);
  await p.waitForFunction(() => ENREGISTREMENT);
  assert.equal(await noir(p), false);

  // écran noir resté noté, mais trace terminée entre-temps : une nouvelle trace démarre écran allumé
  await p.click('#trkMap');
  await p.waitForFunction(() => !ENREGISTREMENT);
  await p.evaluate(() => sessionStorage.setItem('tvi3.noir', '1'));
  await p.reload();
  await pret(p);
  await p.evaluate(() => afficherEcran('vMap'));
  await p.click('#trkMap');
  await p.waitForFunction(() => ENREGISTREMENT);
  assert.equal(await noir(p), false);
  await p.close();
  assert.deepEqual(errors, []);
});
