// Mise à jour de l'appli (service worker) dans un vrai navigateur : une nouvelle version attend au lieu de
// prendre la main pendant que l'ancien code tourne, puis s'installe à un moment sûr, page rechargée.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { lancerNavigateur, openApp, serve } from './aide.mjs';

// version servie (10 caractères hexadécimaux, comme celles de build-sw.mjs) ; legacy = version d'avant ce
// mécanisme, qui ne sait pas attendre (pas de marque SKIP_MSG dans son cache)
let ver = 'aaaaaaaaaa',
  legacy = false,
  fondsCoupes = false, // les fonds de carte ne se téléchargent plus (réseau faible)
  fondChange = false, // un fond a changé dans la nouvelle version
  ignMuet = false; // tuiles IGN envoyées vers un serveur qui ne répond jamais
let server,
  browser,
  dataPerime = false, // le serveur donne un data.json qui ne correspond pas à l'empreinte de sw.js
  demandes = [], // fichiers demandés au serveur
  fondsDemandes = 0;
before(async () => {
  server = await serve({
    rewrite: (p, body) => {
      demandes.push(p);
      if (dataPerime && p === '/data.json') return Buffer.concat([Buffer.from(body), Buffer.from('\n')]);
      if (p.startsWith('/fond/') || p.startsWith('/sun/')) {
        fondsDemandes++;
        if (fondsCoupes) throw new Error('coupé');
      }
      if (p !== '/sw.js') return body;
      let s = String(body).replace(/ski-[0-9a-f]{10}/g, 'ski-' + ver);
      if (fondChange) s = s.replace(/("fond\/plan_lo\.webp":")[0-9a-f]{10}/, '$10123456789');
      if (legacy) s = s.replace("await cache.put(SKIP_MSG, new Response('1'));", '');
      if (ignMuet) s = s.replace("'https://data.geopf.fr/wmts'", `'${server.url}sans-reponse/wmts'`);
      return Buffer.from(s);
    }
  });
  browser = await lancerNavigateur();
});
after(async () => {
  await browser?.close();
  server?.close();
});

// ouvre l'appli et attend que le service worker gère la page ; « marque » repère un rechargement
async function ouvrir() {
  const { page, errors } = await openApp(browser, server.url);
  await page.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 60000 });
  await page.evaluate(() => (window.marque = 1));
  return { page, errors };
}
const etat = page =>
  page.evaluate(async () => ({
    marque: window.marque || 0,
    version: await versionActuelle(),
    caches: (await caches.keys()).filter(k => k.startsWith('ski-')).sort()
  }));
// Attend le rechargement de la page par la nouvelle version. Chromium n'active parfois la nouvelle version
// qu'au bout de 5 minutes (environ une fois sur vingt sous forte charge, même sans réseau, déjà avant 2026-12-17 :
// cause interne au navigateur, aucune requête ni aucun message de l'appli en cours). Sur un téléphone, la mise à
// jour arrive alors un peu plus tard, sans mélange de versions. Le test attend donc jusqu'à 5 min 30 ; d'habitude,
// le rechargement vient en quelques secondes.
const RECHARGEMENT_MAX = 330000,
  DUREE_TEST = { timeout: RECHARGEMENT_MAX + 60000 };
const attendreRechargement = page =>
  page.waitForFunction(() => !window.marque && !document.getElementById('loading') && window.__exposes, null, {
    timeout: RECHARGEMENT_MAX
  });
// version gérant la page, après rechargement (waitForFunction n'attend pas une condition asynchrone)
const versionEnService = async (page, v) => assert.equal((await etat(page)).version, v);
const nouvelleVersion = async (page, v) => {
  ver = v;
  await page.evaluate(async () => {
    const r = await navigator.serviceWorker.getRegistration();
    await r.update();
  });
};

test('premier lancement : un bandeau montre le téléchargement de la carte hors ligne jusqu’au bout', async () => {
  ver = 'aaaaaaaaaa';
  legacy = false;
  const { page, errors } = await openApp(browser, server.url);
  await page.waitForFunction(() => /Carte prête/.test(document.querySelector('#hstat')?.textContent || ''), null, {
    timeout: 60000
  });
  assert.deepEqual(errors, []);
  await page.close();
});

test(
  'nouvelle version : attend pendant que la page tourne, puis s’installe au retour au premier plan',
  DUREE_TEST,
  async () => {
    ver = 'aaaaaaaaaa';
    legacy = false;
    const { page, errors } = await ouvrir();
    assert.deepEqual(await etat(page), { marque: 1, version: 'aaaaaaaaaa', caches: ['ski-aaaaaaaaaa'] });

    // guidage en cours : la nouvelle version, téléchargée, attend sans recharger la page
    await page.evaluate(() => (GUIDAGE = { factice: 1 }));
    await nouvelleVersion(page, 'bbbbbbbbbb');
    // fin du téléchargement de la nouvelle version (versionInstallee : js/appli/mise-a-jour.js)
    assert.ok(
      await page.evaluate(async () => !!(await versionInstallee(await navigator.serviceWorker.getRegistration())))
    );
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await page.waitForTimeout(500);
    assert.deepEqual(await etat(page), {
      marque: 1,
      version: 'aaaaaaaaaa',
      caches: ['ski-aaaaaaaaaa', 'ski-bbbbbbbbbb']
    });

    // fin du guidage, l'appli revient au premier plan : nouvelle version installée, page rechargée
    await page.evaluate(() => {
      GUIDAGE = null;
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await attendreRechargement(page);
    await versionEnService(page, 'bbbbbbbbbb');
    assert.deepEqual(await etat(page), { marque: 0, version: 'bbbbbbbbbb', caches: ['ski-bbbbbbbbbb'] });
    assert.deepEqual(errors, []);
    await page.context().close();
  }
);

test('bouton « Version » : télécharge la nouvelle version et l’installe tout de suite', DUREE_TEST, async () => {
  ver = 'cccccccccc';
  legacy = false;
  const { page } = await ouvrir();
  ver = 'dddddddddd';
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => true });
    chercherMiseAJour();
  });
  await attendreRechargement(page);
  await versionEnService(page, 'dddddddddd');
  await page.context().close();
});

test('depuis une ancienne version (sans attente) : la nouvelle prend la main d’elle-même', DUREE_TEST, async () => {
  ver = 'eeeeeeeeee';
  legacy = true;
  const { page } = await ouvrir();
  legacy = false;
  await nouvelleVersion(page, 'ffffffffff');
  // l'ancien code de la page n'enverra jamais 'skip' : la nouvelle version ne doit pas rester en attente
  await attendreRechargement(page);
  await versionEnService(page, 'ffffffffff');
  await page.context().close();
});

test('premier lancement : la prise en main par le service worker ne recharge pas la page', async () => {
  ver = '1111111111';
  const { page } = await openApp(browser, server.url);
  await page.evaluate(() => (window.marque = 1));
  await page.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 60000 });
  await page.waitForTimeout(500);
  assert.equal(await page.evaluate(() => window.marque), 1);
  await page.context().close();
});

// Une tuile sans réponse doit être abandonnée par le service worker : tant qu'elle est en cours, Chromium n'active
// pas la nouvelle version de l'appli (la mise à jour attendait jusqu'à 5 minutes).
test('une tuile IGN qui ne répond pas est abandonnée au bout de 10 s', { timeout: 60000 }, async () => {
  ver = '2222222222';
  legacy = false;
  ignMuet = true;
  const { page } = await ouvrir();
  const r = await page.evaluate(async url => {
    const t0 = performance.now();
    const res = await fetch(url + 'sans-reponse/wmts?tuile=1').catch(() => null);
    return { statut: res && res.status, secondes: (performance.now() - t0) / 1000 };
  }, server.url);
  ignMuet = false;
  assert.equal(r.statut, 504);
  assert.ok(r.secondes >= 9 && r.secondes < 20, `abandonnée au bout de ${r.secondes} s`);
  assert.equal(server.sansReponse() > 0, true);
  await page.context().close();
});

const fondsEnCache = page =>
  page.evaluate(async () => {
    const c = await caches.open('ski-' + (await versionActuelle()));
    return {
      fonds: (await c.keys()).filter(r => /\/(fond|sun)\//.test(r.url)).length,
      planLo: (await (await c.match('sw-empreintes')).json())['fond/plan_lo.webp']
    };
  });
test('mise à jour sur réseau faible : fonds gardés, rien à retélécharger, complétés ensuite', DUREE_TEST, async () => {
  ver = '3333333333';
  legacy = false;
  const { page } = await ouvrir();
  const avant = await fondsEnCache(page);
  assert.ok(avant.fonds > 130);
  fondsCoupes = fondChange = true;
  fondsDemandes = 0;
  await nouvelleVersion(page, '4444444444');
  assert.ok(
    await page.evaluate(async () => !!(await versionInstallee(await navigator.serviceWorker.getRegistration())))
  );
  assert.equal(fondsDemandes, 1, 'seul le fond changé est demandé');
  // écran SOS ouvert : pas de rechargement
  await page.evaluate(() => {
    afficherEcran('vSos');
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.waitForTimeout(500);
  assert.equal((await etat(page)).version, '3333333333');
  await page.evaluate(() => {
    afficherEcran('vMap');
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await attendreRechargement(page);
  await versionEnService(page, '4444444444');
  assert.deepEqual(await fondsEnCache(page), avant, 'ancienne image gardée, aucun fond perdu');
  // réseau revenu : le fond manqué est repris au lancement suivant
  fondsCoupes = false;
  await page.reload();
  let apres;
  for (let i = 0; i < 40; i++) {
    await page.waitForTimeout(250);
    apres = await fondsEnCache(page).catch(() => ({}));
    if (apres.planLo === '0123456789') break;
  }
  assert.deepEqual(apres, { fonds: avant.fonds, planLo: '0123456789' });
  fondChange = false;
  await page.context().close();
});

test(
  'mise à jour : seuls les fichiers changés ou douteux sont téléchargés, le reste est recopié',
  DUREE_TEST,
  async () => {
    ver = '5555555555';
    dataPerime = true;
    const { page } = await ouvrir();
    // une page ouverte ne redemande rien au serveur : tout ce qui suit vient de l'installation
    const installer = async v => {
      demandes = [];
      await nouvelleVersion(page, v);
      assert.ok(
        await page.evaluate(async () => !!(await versionInstallee(await navigator.serviceWorker.getRegistration())))
      );
      return page.evaluate(async v => {
        const c = await caches.open('ski-' + v);
        return { total: (await c.keys()).length, js: (await (await c.match('js/main.js')).text()).length };
      }, v);
    };
    const cache = await installer('6666666666');
    assert.deepEqual(
      demandes.filter(p => p !== '/sw.js'),
      ['/data.json'],
      'contenu différent de son empreinte : redemandé, et lui seul'
    );
    assert.ok(cache.total > 250 && cache.js > 1000, 'la nouvelle version est complète');
    dataPerime = false;
    await page.context().close();
  }
);
