// Quand ça se passe mal : téléchargement coupé puis repris, lien de rendez-vous périmé, très grosse sauvegarde.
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
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64'
);

test('carte hors ligne : coupée en route, elle s’arrête, garde le reçu, puis reprend là où elle en était', async () => {
  const { page: p, errors } = await openApp(browser, server.url, { serviceWorkers: 'block' });
  await p.unroute(/^https?:\/\/(?!127\.0\.0\.1)/);
  let recues = 0,
    demandes = 0,
    limite = 40;
  await p.route(/data\.geopf\.fr/, r => {
    demandes++;
    if (recues >= limite) return r.abort();
    recues++;
    return r.fulfill({ contentType: 'image/png', headers: { 'access-control-allow-origin': '*' }, body: PNG });
  });
  await p.evaluate(() => {
    window.verrous = { pris: 0, rendus: 0 };
    Object.defineProperty(navigator, 'wakeLock', {
      configurable: true,
      value: {
        request: async () => (verrous.pris++, { released: false, release: async () => void verrous.rendus++ })
      }
    });
    afficherEcran('vMap');
    $('#layBtn').click();
  });
  await p.waitForSelector('#offDl');
  const tuiles = Array.from({ length: 100 }, (_, i) => `${66000 + i}/47000`);
  const telecharger = () =>
    p.evaluate(async t => {
      await telechargerHorsLigne(t);
      const c = await caches.open('tvi-tiles-pack');
      return { toast: $('#toast').textContent, gardees: (await c.keys()).length, occupe: horsLigneEnCours, verrous };
    }, tuiles);
  const coupe = await telecharger();
  assert.match(coupe.toast, /Réseau perdu : arrêté à 20 %/);
  assert.equal(coupe.gardees, 40);
  assert.equal(coupe.occupe, false);
  assert.ok(demandes < 70, `${demandes} demandes : le reste n'est pas essayé pour rien`);
  assert.deepEqual(coupe.verrous, { pris: 1, rendus: 1 }, 'écran gardé allumé, puis rendu');

  limite = 1e9;
  demandes = 0;
  const reprise = await telecharger();
  assert.match(reprise.toast, /Détail hors ligne enregistré/);
  assert.equal(reprise.gardees, 200);
  assert.equal(demandes, 160, 'les 40 déjà reçues ne sont pas redemandées');
  await p.close();
  assert.deepEqual(errors, []);
});

test('rendez-vous : un lien déjà passé ne remplace pas celui qui est prévu, et le dit', async () => {
  const { page: p, errors } = await openApp(browser, server.url);
  await p.goto(server.url + '?pt=45.45,6.95&n=Midi&rdv=12:30&d=2027-03-22');
  await pret(p);
  await p.goto(server.url + '?pt=45.46,6.96&n=Hier&rdv=12:30&d=2027-03-21');
  await pret(p);
  const r = await p.evaluate(() => ({
    prevu: RENDEZ_VOUS.n,
    question: $('#dlgRdvIn').classList.contains('on'),
    toast: $('#toast').textContent
  }));
  assert.equal(r.prevu, 'Midi');
  assert.equal(r.question, false);
  assert.match(r.toast, /Ce rendez-vous est passé : Hier/);
  await p.close();
  assert.deepEqual(errors, []);
});

test('sauvegarde : deux semaines de traces GPS bien remplies se restaurent sur un autre téléphone', async () => {
  const { page: p, errors } = await openApp(browser, server.url);
  const r = await p.evaluate(async () => {
    const data = { 'tvi3.done': '[]' };
    for (let j = 10; j < 24; j++) {
      const a = [];
      for (let i = 0; i < 25000; i++) a.push([32400 + i, 500.1 + (i % 400), 700.1 + (i % 300), 12]);
      data['tvi3.trk.2027-03-' + j] = JSON.stringify(a);
    }
    const f = new File([JSON.stringify({ app: 'carte-ski', v: 1, date: '2027-03-24', data })], 'sauvegarde.json');
    await choisirSauvegarde(f);
    if (!$('#dlgBk').classList.contains('on')) return { mo: f.size / 1e6, refus: $('#toast').textContent };
    await appliquerSauvegarde('replace');
    return { mo: f.size / 1e6, jours: cles().filter(k => k.startsWith('tvi3.trk.2027')).length };
  });
  assert.ok(r.mo > 8, `${r.mo} Mo`);
  assert.equal(r.jours, 14, r.refus);
  await p.close();
  assert.deepEqual(errors, []);
});

test('stockage refusé par le navigateur : l’appli démarre et prévient que rien ne s’enregistre', async () => {
  const p = await browser.newPage({ viewport: { width: 390, height: 800 }, serviceWorkers: 'block' });
  const errors = [];
  p.on('pageerror', e => errors.push(e.message));
  await p.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
  await p.addInitScript(() => {
    for (const k of ['localStorage', 'sessionStorage', 'indexedDB'])
      Object.defineProperty(window, k, {
        get() {
          throw new DOMException('refusé', 'SecurityError');
        }
      });
  });
  await p.goto(server.url);
  await p.waitForFunction(() => !document.querySelector('#loading'));
  await p.waitForFunction(() => /Rien ne s’enregistre/.test(document.querySelector('#toast')?.textContent));
  await p.close();
  assert.deepEqual(errors, []);
});

test('texte très agrandi (écran utile de 244 px) : rien ne déborde sur le côté', async () => {
  const { page: p, errors } = await openApp(browser, server.url, { viewport: { width: 244, height: 500 } });
  const r = await p.evaluate(() => {
    $('#hstat').hidden = false;
    $('#hstat').textContent = 'Carte prête hors ligne';
    return ['vToday', 'vMap', 'vList', 'vMe', 'vSos'].map(e => {
      afficherEcran(e);
      const coupees = [...document.querySelectorAll('.puce')].filter(b => b.scrollWidth > b.clientWidth);
      return [e, document.documentElement.scrollWidth <= innerWidth, coupees.length];
    });
  });
  assert.deepEqual(
    r.filter(([, tient, coupees]) => !tient || coupees),
    []
  );
  await p.close();
  assert.deepEqual(errors, []);
});
