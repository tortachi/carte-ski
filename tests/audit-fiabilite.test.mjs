// Défauts trouvés à l'audit de fiabilité : abonné qui plante, fin d'essai mémoire pleine, traces invisibles, arrivée gardée
// par rang, messages faux ou absents quand la mémoire ou un fichier manque. Dans un vrai navigateur.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { browser, openApp, ouvrir, preparer, pret, serve } from './aide.mjs';

preparer();
const JOUR = '2027-03-21',
  TRACE = Array.from({ length: 60 }, (_, i) => [36000 + i * 5, 700 + i * 2, 700 + i * 2]);
// appli servie sans les fichiers dont le chemin correspond à absent
async function sansFichier(absent) {
  const s = await serve({
    rewrite: (p, c) => {
      if (absent.test(p)) throw new Error('introuvable');
      return c;
    }
  });
  const { page, errors } = await openApp(browser, s.url, { serviceWorkers: 'block' });
  return { p: page, errors, fermer: async () => (await page.close(), s.close()) };
}
// tous les messages affichés depuis le chargement : le dernier peut en remplacer un autre
const garderMessages = p =>
  p.addInitScript(() => {
    window.dits = [];
    new MutationObserver(() => window.dits.push(document.querySelector('#toast span')?.textContent || '')).observe(
      document,
      { childList: true, subtree: true }
    );
  });
const tousMessages = p => p.evaluate(() => window.dits.join(' | '));
const message = p => p.evaluate(() => $('#toast span')?.textContent || '');

test('événements : un abonné qui plante ne prive pas les suivants, et son erreur est au journal', async () => {
  const { page: p } = await ouvrir();
  const r = await p.evaluate(async () => {
    const vus = [];
    ecouter('essai-panne', () => vus.push(1));
    ecouter('essai-panne', () => {
      throw Object.assign(new Error('panne guidage'), {
        stack: 'Error: panne\n at f (http://x.test/js/gps/guidage.js:3:4)'
      });
    });
    ecouter('essai-panne', () => vus.push(3));
    signaler('essai-panne');
    const rejet = new Error('promesse');
    rejet.stack = 'g@http://x.test/js/trajet/calcul.js:7:1';
    Promise.reject(rejet);
    await new Promise(f => setTimeout(f, 200));
    return { vus, journal: lire('tvi3.err', []).map(e => [e.m.replace(/^Uncaught Error: |^Error: /, ''), e.c]) };
  });
  assert.deepEqual(r.vus, [1, 3]);
  assert.deepEqual(r.journal.sort(), [
    ['panne guidage', 'GPS'],
    ['promesse', 'itinéraires']
  ]);
  await p.close();
});

test('mode essai : mémoire pleine à l’arrêt, rien n’est perdu ; remis au lancement suivant', async () => {
  const { page: p, errors } = await ouvrir({ date: '2026-12-16T10:00:00+01:00' }); // avant le séjour : l'essai ne s'arrête pas seul
  const notes = JSON.stringify({ x: 'ma note' });
  await p.evaluate(n => localStorage.setItem('tvi3.notesRestos', n), notes);
  await Promise.all([p.waitForEvent('load'), p.evaluate(() => demarrerEssai('2027-03-16', 600))]);
  await pret(p);
  await p.evaluate(() => sessionStorage.setItem('plein', '1'));
  await garderMessages(p);
  await p.addInitScript(() => {
    const ecrit = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) {
      if (k === 'tvi3.notesRestos' && sessionStorage.getItem('plein')) throw new DOMException('', 'QuotaExceededError');
      return ecrit.call(this, k, v);
    };
  });
  await p.reload();
  await pret(p);
  await Promise.all([p.waitForEvent('load'), p.evaluate(() => arreterEssai(true))]);
  await pret(p);
  assert.match(await tousMessages(p), /reste à remettre/);
  assert.deepEqual(await p.evaluate(() => Object.keys(lire('tvi3.simBk'))), ['tvi3.notesRestos']);
  await p.evaluate(() => sessionStorage.removeItem('plein'));
  await p.reload();
  await p.waitForFunction(n => localStorage.getItem('tvi3.notesRestos') === n, notes);
  await p.waitForFunction(() => localStorage.getItem('tvi3.simBk') === null);
  await p.close();
  assert.deepEqual(errors, []);
});

test('stockage : anciennes données refusées par IndexedDB, les traces restent visibles', async () => {
  const { page: p, errors } = await ouvrir();
  await p.evaluate(
    async ([j, t]) => {
      ecrire('tvi3.trk.' + j, t);
      await new Promise(f => setTimeout(f, 300));
      localStorage.setItem('tvi3.wx', '{"x":1}');
      localStorage.setItem('tvi3.trk.' + j, JSON.stringify([[36500, 1, 1]]));
      localStorage.setItem('tvi3.trkq.' + j, JSON.stringify({ k: 1, a: [[36600, 2, 2]] }));
      sessionStorage.setItem('plein', '1');
    },
    [JOUR, TRACE]
  );
  await garderMessages(p);
  await p.addInitScript(() => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...a) {
      if (sessionStorage.getItem('plein')) throw new DOMException('', 'QuotaExceededError');
      return put.apply(this, a);
    };
  });
  const nb = () => p.evaluate(j => lireTrace(j).length, JOUR);
  await p.reload();
  await pret(p);
  assert.equal(await nb(), 62);
  assert.match(await tousMessages(p), /Mémoire du téléphone pleine/);
  await p.evaluate(() => sessionStorage.removeItem('plein'));
  await p.reload();
  await pret(p);
  assert.equal(await nb(), 62);
  assert.equal(await p.evaluate(j => localStorage.getItem('tvi3.trk.' + j), JOUR), null);
  await p.close();
  assert.deepEqual(errors, []);
});

test('dernière arrivée : la même remontée après un changement de la liste ; un ancien rang ne propose rien', async () => {
  const { page: p, errors } = await ouvrir();
  const nom = await p.evaluate(() => {
    const o = [...$('#rTo').options].find(x => x.value.startsWith('lt:'));
    garderArrivee(o.value);
    return o.text;
  });
  await p.route('**/data.json', async r => {
    const d = await (await r.fetch()).json();
    d.lifts.unshift({ ...d.lifts[5], id: 'nouvelle' });
    await r.fulfill({ json: d });
  });
  await p.reload();
  await pret(p);
  assert.equal(await p.evaluate(() => $('#rTo').selectedOptions[0].text), nom);
  await p.evaluate(() => ecrire('tvi3.rto', 'lt:12'));
  await p.reload();
  await pret(p);
  assert.equal(await p.evaluate(() => $('#rTo').value), '');
  await p.close();
  assert.deepEqual(errors, []);
});

test('note de restaurant : mémoire pleine, jamais annoncée comme enregistrée', async () => {
  const { page: p } = await ouvrir();
  const r = await p.evaluate(async () => {
    Storage.prototype.setItem = () => {
      throw new DOMException('', 'QuotaExceededError');
    };
    const dits = [];
    for (const t of ['une', 'deux']) {
      const z = document.createElement('textarea');
      z.dataset.note = 'zz';
      z.value = t;
      document.body.append(z);
      z.dispatchEvent(new Event('change', { bubbles: true }));
      dits.push($('#toast span').textContent);
      await new Promise(f => setTimeout(f, 600));
    }
    return dits;
  });
  for (const t of r) assert.match(t, /non enregistrée/);
  await p.close();
});

test('relief absent : carnet affiché, GPX exporté sans altitude, plan avec « Réessayer »', async () => {
  const { p, errors, fermer } = await sansFichier(/relief\.png/);
  await p.evaluate(([j, t]) => (ecrire('tvi3.trk.' + j, t), afficherEcran('vMe')), [JOUR, TRACE]);
  await p.waitForFunction(() => /Relief pas encore chargé/.test($('#carnet').textContent));
  assert.match(await p.evaluate(() => $('#carnet').textContent), /parcourus/);
  const [f] = await Promise.all([
    p.waitForEvent('download'),
    p.evaluate(j => {
      Object.defineProperty(navigator, 'canShare', { configurable: true, value: undefined });
      return exporterGpx(j);
    }, JOUR)
  ]);
  assert.match(f.suggestedFilename(), /\.gpx$/);
  assert.match(await message(p), /sans les altitudes/);
  await p.evaluate(() => (afficherEcran('vMap'), $('#bSch').click()));
  await p.waitForSelector('#msgsch button');
  assert.match(await p.evaluate(() => $('#msgsch').textContent), /n’a pas pu se charger/);
  // le bouton reçoit bien le toucher, malgré le calque transparent qui le contient
  await p.click('#msgsch button');
  await p.waitForSelector('#msgsch button');
  await fermer();
  assert.deepEqual(errors, []);
});

test('vue 3D : photo absente, le bouton dit toujours le fond affiché ; échec d’ouverture au journal', async () => {
  const { p, fermer } = await sansFichier(/ortho_3d/);
  await p.evaluate(() => ouvrir3d());
  await p.waitForFunction(() => VUE_3D);
  await p.evaluate(() => $('#bg3d').click());
  await p.waitForFunction(() => /fond de carte n’a pas pu/.test($('#toast span').textContent));
  assert.deepEqual(await p.evaluate(() => [$('#bg3d').textContent, $('#bg3d').disabled]), [
    'Fond de carte : IGN',
    false
  ]);
  const journal = await p.evaluate(async () => {
    fermer3d();
    HTMLCanvasElement.prototype.getContext = () => null;
    await ouvrir3d();
    return lire('tvi3.err', []).map(e => e.m);
  });
  assert.ok(
    journal.some(m => m.startsWith('3D : ')),
    JSON.stringify(journal)
  );
  await fermer();
});

test('SOS sans position : une seule attente, même après dix ouvertures', async () => {
  const { page: p, errors } = await ouvrir();
  const n = await p.evaluate(async () => {
    const attendre = window.setTimeout;
    let poses = 0;
    navigator.geolocation.watchPosition = () => 1;
    navigator.geolocation.clearWatch = () => {};
    window.setTimeout = (f, d, ...a) => {
      if (d !== 4000) return attendre(f, d, ...a);
      poses++;
      return attendre(f, 100, ...a);
    };
    for (let i = 0; i < 10; i++) {
      afficherEcran('vToday');
      afficherEcran('vSos');
    }
    poses = 0;
    await new Promise(f => attendre(f, 1000));
    return poses;
  });
  assert.ok(n >= 1 && n <= 11, String(n));
  await p.close();
  assert.deepEqual(errors, []);
});
