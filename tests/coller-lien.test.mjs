// « Coller un lien reçu » : retrouver le lien dans un message, et l'ouvrir dans l'appli.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { browser, openApp, preparer, server } from './aide.mjs';
import { lienRecu } from '../js/logique/lien.js';

preparer();

const APPLI = 'https://exemple.fr/carte/';
test('lien retrouvé dans un message, et seulement s’il vient de l’appli', () => {
  const journee = `${APPLI}#journee=eyJkIjoxfQ%3D%3D`;
  assert.deepEqual(lienRecu(`Journée de ski : Lac\n${journee}\nà demain !`, APPLI), {
    recherche: '',
    journee: '#journee=eyJkIjoxfQ%3D%3D'
  });
  assert.equal(
    lienRecu(`(voir ${APPLI}index.html?pt=45.4,6.9&n=Banc&x=1).`, APPLI)?.recherche,
    '?pt=45.4%2C6.9&n=Banc'
  );
  assert.match(
    lienRecu(`https://autre.fr/ puis ${APPLI}?pt=45.4,6.9&rdv=12:30&d=2027-03-16`, APPLI).recherche,
    /rdv=12/
  );
  for (const t of [
    '',
    'bonjour',
    APPLI,
    'https://',
    `https://exemple.fr/autre/?pt=1,2`,
    `https://piege.fr/carte/#journee=x`
  ])
    assert.equal(lienRecu(t, APPLI), null, t);
});

const JOURNEE = { dep: 600, etapes: [{ v: 'v:lac', n: 'Tignes Le Lac', pause: 0, h: null }] };
const lienJ = '#journee=' + encodeURIComponent(Buffer.from(JSON.stringify(JOURNEE)).toString('base64'));
async function ouvrir(presse) {
  const r = await openApp(browser, server.url, { date: '2027-03-16T09:05:00+01:00', serviceWorkers: 'block' });
  await r.page.evaluate(t => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { readText: () => (t === null ? Promise.reject(new Error('refusé')) : Promise.resolve(t)) }
    });
    afficherEcran('vToday');
    $('#tdItin').open = true;
  }, presse);
  return { p: r.page, errors: r.errors };
}

test('journée copiée : un seul appui', async () => {
  const { p, errors } = await ouvrir('Journée\n' + server.url + lienJ);
  await p.click('#coller');
  await p.waitForSelector('#jListe li');
  assert.match(await p.textContent('#jListe .jet b'), /Tignes Le Lac/);
  assert.equal(await p.locator('#dlgColler.on').count(), 0);
  await p.close();
  assert.deepEqual(errors, []);
});

test('presse-papiers refusé : on colle à la main ; sans lien, l’appli l’explique', async () => {
  const { p, errors } = await ouvrir(null);
  await p.click('#coller');
  await p.waitForSelector('#dlgColler.on');
  assert.equal(await p.isVisible('#collerErr'), false);
  await p.fill('#collerT', 'rien ici');
  await p.click('#fColler [type="submit"]');
  assert.match(await p.textContent('#collerErr'), /Pas de lien/);
  // un rendez-vous : l'appli redémarre et l'affiche
  await p.fill('#collerT', `Rendez-vous : ${server.url}?pt=45.46800,6.90600&n=Banc&rdv=12:30&d=2027-03-16`);
  await Promise.all([p.waitForNavigation(), p.click('#fColler [type="submit"]')]);
  await p.waitForSelector('.rdvc');
  assert.match(await p.textContent('.rdvc'), /12:30.*Banc/s);
  await p.close();
  assert.deepEqual(errors, []);
});

test('guidage en cours : le lien d’un rendez-vous ne l’interrompt pas', async () => {
  const { p, errors } = await ouvrir(`${server.url}?pt=45.46800,6.90600&n=Banc&rdv=12:30&d=2027-03-16`);
  await p.evaluate(() => {
    changerGUIDAGE({ steps: [], P: [], cum: [], sIdx: [], i: 0, off: 0, opt: {}, total: 0 });
    $('#coller').click();
  });
  await p.waitForFunction(() => /guidage/.test(document.querySelector('#toast')?.textContent ?? ''));
  assert.equal(await p.evaluate(() => location.search), '');
  await p.close();
  assert.deepEqual(errors, []);
});
