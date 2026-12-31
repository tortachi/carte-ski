// Vitesse : à la première visite, rien d'inutile ne passe avant les trajets et rien n'est téléchargé deux fois ;
// pendant un geste, la carte n'est déplacée qu'une fois par image affichée.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { browser, NAVIGATEUR, openApp, ouvrir, preparer, pret, serve, server } from './aide.mjs';

preparer();

test('première visite : le fond de carte attend que la carte s’affiche, le relief attend le réseau des pistes', async t => {
  const demandes = [];
  const serveur = await serve({ rewrite: (p, corps) => (demandes.push(p), corps) });
  const { page, errors } = await openApp(browser, serveur.url, { serviceWorkers: 'block' });
  t.after(async () => {
    await page.close();
    serveur.close();
  });
  await page.waitForFunction(() => ALTITUDES);
  assert.deepEqual(
    demandes.filter(p => p.startsWith('/fond/')),
    []
  );
  assert.ok(demandes.indexOf('/graph.json') < demandes.indexOf('/relief.png'));
  await page.click('#tabs [data-v="vMap"]');
  await page.waitForFunction(() => document.querySelectorAll('#gLo image').length === 1);
  await page.waitForFunction(() => document.querySelectorAll('#gHi image').length === 16);
  // changer de fond, carte cachée, puis revenir : c'est le nouveau fond qui s'affiche
  const href = await page.evaluate(() => {
    afficherEcran('vToday');
    changerFondCarte('ortho');
    dessinerFond();
    const cachee = document.querySelectorAll('#gBg image').length;
    afficherEcran('vMap');
    return [cachee, document.querySelector('#gLo image').getAttribute('href')];
  });
  assert.deepEqual(href, [0, 'fond/ortho_lo.webp']);
  assert.deepEqual(errors, []);
});

// Page ouverte sans openApp : Playwright coupe le cache du navigateur dès qu'une requête est interceptée. La
// météo est donc coupée dans la page. WebKit range autrement ce qu'il a reçu : seul Chromium permet de compter ici.
test(
  'première visite : le service worker reprend ce que la page a déjà reçu',
  { skip: NAVIGATEUR !== 'chromium' },
  async t => {
    const fois = new Map();
    const serveur = await serve({
      gardable: true,
      rewrite: (p, corps) => (fois.set(p, (fois.get(p) || 0) + 1), corps)
    });
    const p = await browser.newPage({ viewport: { width: 390, height: 800 } });
    t.after(async () => {
      await p.close();
      serveur.close();
    });
    await p.addInitScript(() => {
      const demander = window.fetch;
      window.fetch = (u, o) =>
        new URL(u, location.href).origin === location.origin ? demander(u, o) : Promise.reject(new TypeError('coupé'));
    });
    await p.goto(serveur.url);
    await p.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 60000 });
    assert.ok(fois.size > 300, 'tout le site est rangé : ' + fois.size);
    const deuxFois = [...fois].filter(([f, n]) => n > 1 && !['/sw.js', '/index.html'].includes(f)).map(([f]) => f);
    // un fichier demandé par la page au même instant (une police) n'est pas encore gardé : quelques-uns, pas 180
    assert.ok(deuxFois.length <= 5, 'téléchargés deux fois : ' + deuxFois.join(', '));
  }
);

test('geste : une seule mise à jour de la carte par image, et la carte finit sous les doigts', async () => {
  const { page, errors } = await ouvrir();
  await page.click('#tabs [data-v="vMap"]');
  const r = await page.evaluate(async () => {
    const image = () => new Promise(f => requestAnimationFrame(() => requestAnimationFrame(f)));
    await image();
    const m = carteSvg.getBoundingClientRect(),
      cx = m.left + m.width / 2,
      cy = m.top + m.height / 2;
    const doigt = (type, id, x, y) =>
      (type === 'pointerdown' ? carteSvg : window).dispatchEvent(
        new PointerEvent(type, { pointerId: id, clientX: x, clientY: y, bubbles: true })
      );
    const sousLeDoigt = (x, y) => {
      const s = versSvg(x, y);
      return versCarte(s.x, s.y);
    };
    let ecritures = 0;
    const poser = calqueCarte.setAttribute;
    calqueCarte.setAttribute = function (...a) {
      ecritures++;
      return poser.apply(this, a);
    };
    // un doigt : 20 mouvements dans la même image
    const avant = sousLeDoigt(cx, cy);
    doigt('pointerdown', 1, cx, cy);
    for (let i = 1; i <= 20; i++) doigt('pointermove', 1, cx + 2 * i, cy + i);
    doigt('pointerup', 1, cx + 40, cy + 20);
    const apres = sousLeDoigt(cx + 40, cy + 20),
      glisse = ecritures;
    // deux doigts qui s'écartent de 100 à 200 px : zoom doublé, même point au milieu
    const z = zoom,
      milieu = sousLeDoigt(cx, cy);
    ecritures = 0;
    doigt('pointerdown', 1, cx - 50, cy);
    doigt('pointerdown', 2, cx + 50, cy);
    for (let i = 1; i <= 25; i++) {
      doigt('pointermove', 1, cx - 50 - 2 * i, cy);
      doigt('pointermove', 2, cx + 50 + 2 * i, cy);
    }
    doigt('pointerup', 1, cx - 100, cy);
    doigt('pointerup', 2, cx + 100, cy);
    const fin = sousLeDoigt(cx, cy);
    delete calqueCarte.setAttribute;
    return {
      glisse,
      ecart: Math.hypot(apres.x - avant.x, apres.y - avant.y),
      pince: ecritures,
      facteur: zoom / z,
      ecartMilieu: Math.hypot(fin.x - milieu.x, fin.y - milieu.y)
    };
  });
  assert.equal(r.glisse, 1);
  assert.equal(r.pince, 1);
  assert.ok(r.ecart < 0.5, 'le point suit le doigt : ' + r.ecart);
  assert.ok(Math.abs(r.facteur - 2) < 0.01, 'zoom : ' + r.facteur);
  assert.ok(r.ecartMilieu < 0.5, 'le milieu reste en place : ' + r.ecartMilieu);
  assert.deepEqual(errors, []);
  await page.close();
});

test('démarrage : la 3D, le plan, l’image et les nouveautés n’arrivent qu’une fois l’appli prête', async () => {
  const p = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const vus = [];
  p.on('request', r => vus.push(new URL(r.url()).pathname));
  await p.addInitScript(() => {
    new MutationObserver((_, o) => {
      if (!document.body || document.querySelector('#loading') || !document.querySelector('#gP')) return;
      o.disconnect();
      window.avantPret = performance.getEntriesByType('resource').map(r => new URL(r.name).pathname);
    }).observe(document, { subtree: true, childList: true });
  });
  await p.goto(server.url);
  await p.waitForFunction(() => window.avantPret);
  const avant = await p.evaluate(() => window.avantPret);
  assert.ok(avant.includes('/data.json') && avant.includes('/js/demarrage.js'));
  assert.deepEqual(
    avant.filter(f => /^\/js\/(vue3d|schema|resume\/image|appli\/nouveautes)/.test(f)),
    []
  );
  assert.equal(vus.filter(f => f === '/data.json').length, 1, 'data.json demandé une seule fois');
  await p.waitForFunction(() => document.querySelector('#nouvListe li'));
  await p.close();
});

test('3D : code pas encore chargé et réseau coupé, le bouton le dit et marche ensuite', async () => {
  const p = await browser.newPage({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  await p.route(/\/js\/schema\/vue-schema\.js/, r => r.abort());
  await p.goto(server.url);
  await p.locator('#loading').waitFor({ state: 'detached' });
  await p.evaluate(() => document.querySelector('[data-v=vMap]').click());
  await p.click('#layBtn');
  await p.click('#bSch');
  await p.waitForFunction(() => /Plan : chargement impossible/.test(document.querySelector('#toast')?.textContent));
  await p.click('#b3d');
  await p.waitForSelector('#v3d.on');
  await p.close();
});

test('carte dessinée cachée : en y allant, même vue et mêmes noms que si l’appli s’était ouverte dessus', async () => {
  const lire = async directe => {
    const { page: p } = await openApp(browser, server.url, { viewport: { width: 390, height: 844 } });
    if (directe) {
      await p.reload(); // déjà ouverte ce jour : l'appli commence par la carte
      await pret(p);
    }
    const depart = await p.evaluate(() => document.querySelector('.view.on').id);
    if (!directe) await p.evaluate(() => document.querySelector('[data-v=vMap]').click());
    await p.waitForTimeout(400);
    const r = await p.evaluate(() => {
      const c = centreVue();
      return {
        centre: [Math.round(c.x), Math.round(c.y)],
        noms: [...document.querySelectorAll('#gLab text:not(.off)')].map(t => t.textContent).sort(),
        icone: document.querySelector('#gPoi .ic').getAttribute('transform')
      };
    });
    await p.close();
    return { depart, r };
  };
  const [cachee, directe] = [await lire(false), await lire(true)];
  assert.deepEqual([cachee.depart, directe.depart], ['vToday', 'vMap']);
  assert.ok(directe.r.noms.length > 5);
  assert.deepEqual(cachee.r, directe.r);
});
