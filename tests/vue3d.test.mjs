// Vue 3D, avec de vrais appuis : fiche sous le doigt, sommets, survol d'un itinéraire.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { lancerNavigateur, openApp, serve } from './aide.mjs';

let server, browser;
before(async () => {
  server = await serve();
  browser = await lancerNavigateur();
});
after(async () => {
  await browser?.close();
  server?.close();
});
const ouvrir = async p => {
  await p.click('[data-v=vMap]');
  await p.click('#b3d');
  await p.waitForFunction(() => VUE_3D && !$('#msg3d').textContent, null, { timeout: 30000 });
};

test('3D : toucher ouvre la fiche d’une piste ou du relief, et nomme les sommets une seule fois', async () => {
  const { page: p, errors } = await openApp(browser, server.url);
  await ouvrir(p);
  const vus = {};
  for (let y = 260; y < 640 && !(vus.Relief && vus.autre); y += 40)
    for (let x = 60; x < 340 && !(vus.Relief && vus.autre); x += 40) {
      await p.evaluate(() => fermerFiche());
      await p.waitForTimeout(220); // la fiche glisse hors de l'écran
      await p.mouse.click(x, y);
      const t = await p.evaluate(() => ($('#sheet').classList.contains('on') ? $('#sheetBody h3').textContent : ''));
      if (t) vus[t.startsWith('Relief') ? 'Relief' : 'autre'] = { t, x, y };
    }
  assert.ok(vus.autre, 'une piste ou une remontée sous le doigt');
  assert.ok(vus.Relief, 'un point du relief sous le doigt');
  const alt = Number(vus.Relief.t.match(/(\d+) m/)[1]);
  assert.ok(alt > 1300 && alt < 3700, vus.Relief.t);

  // sommets vus de ce point
  // la vue bouge encore un peu après le premier appui : on retouche le même point tant que le bouton n'apparaît pas
  let bouton = null;
  for (let essai = 0; essai < 4 && !bouton; essai++) {
    await p.evaluate(() => fermerFiche());
    await p.waitForTimeout(220);
    await p.mouse.click(vus.Relief.x, vus.Relief.y);
    bouton = await p.waitForSelector('#sheetBody [data-a3=pano]', { timeout: 4000 }).catch(() => null);
  }
  assert.ok(bouton, 'le bouton « Quels sommets d’ici ? » apparaît sur le point du relief');
  await bouton.click();
  await p.waitForSelector('#panobar.on');
  const sommets = () =>
    p.evaluate(() =>
      [...document.querySelectorAll('#lab3d .pk')].map(e => e.textContent).filter(t => t.endsWith(' km'))
    );
  // altitude du point touché, à 10 m près : la caméra continue de bouger après le premier appui
  const alt2 = Number((await p.textContent('#panoTxt')).match(/ce point \((\d+) m\)/)[1]);
  assert.ok(Math.abs(alt2 - alt) <= 20, `${alt2} m au lieu de ${alt} m`);
  await p.click('#pano3d');
  const un = await sommets();
  await p.click('#pano3d');
  assert.deepEqual(await sommets(), un, 'deuxième appui : pas de noms en double');
  assert.equal(new Set(un).size, un.length);
  // glisser tourne le regard
  const avant = await p.textContent('#panoTxt');
  await p.mouse.move(300, 450);
  await p.mouse.down();
  await p.mouse.move(100, 450, { steps: 4 });
  await p.mouse.up();
  assert.notEqual(await p.textContent('#panoTxt'), avant);
  await p.click('#panoX');
  assert.deepEqual(await sommets(), []);
  await p.click('#x3d');
  await p.close();
  assert.deepEqual(errors, []);
});

test('3D : survol d’un itinéraire jusqu’au bout, puis arrêté du doigt', async () => {
  const { page: p, errors } = await openApp(browser, server.url);
  await p.click('[data-v=vToday]');
  await p.evaluate(() => ($('#tdItin').open = true));
  await p.selectOption('#rFrom', 'v:claret');
  await p.selectOption('#rTo', 'v:daille');
  await p.click('#rGo');
  await p.waitForSelector('#rOut .res');
  await p.evaluate(() =>
    [...document.querySelectorAll('#rOut button')].find(b => /carte/i.test(b.textContent)).click()
  );
  await p.click('#bannerFly');
  await p.waitForSelector('#flybar.on', { timeout: 30000 });
  await p.click('#flyS');
  await p.click('#flyS');
  assert.equal(await p.textContent('#flyS'), '×4');
  await p.waitForFunction(() => parseFloat($('#flyP').style.width) > 20, null, { timeout: 60000 });
  assert.ok((await p.textContent('#flyTxt')).trim(), 'le nom de l’étape');
  await p.waitForFunction(() => !$('#flybar').classList.contains('on'), null, { timeout: 90000 });
  assert.equal(await p.textContent('#flyTxt'), 'Tout l’itinéraire');
  // de nouveau, arrêté par un doigt posé sur le relief : aucune fiche ne s'ouvre
  await p.click('#fly3d');
  await p.waitForSelector('#flybar.on');
  await p.mouse.click(195, 420);
  assert.equal(await p.evaluate(() => $('#flybar').classList.contains('on')), false);
  assert.equal(await p.evaluate(() => $('#sheet').classList.contains('on')), false);
  // « sommets » touché pendant un survol : le survol s'arrête
  await p.click('#fly3d');
  await p.waitForSelector('#flybar.on');
  await p.click('#pano3d');
  assert.equal(await p.evaluate(() => $('#flybar').classList.contains('on')), false, 'survol arrêté');
  await p.close();
  assert.deepEqual(errors, []);
});

test('3D : chaque village et chaque sommet n’est nommé qu’une fois', async () => {
  const { page: p, errors } = await openApp(browser, server.url);
  await ouvrir(p);
  const noms = await p.evaluate(() =>
    [...document.querySelectorAll('#lab3d > :not(.poi3)')].map(e => e.textContent.replace(/ \d+$/, ''))
  );
  assert.ok(noms.includes('Grande Motte') && noms.includes('Val Claret'), noms.join(', '));
  assert.deepEqual(
    noms.filter((n, i) => noms.indexOf(n) !== i),
    []
  );
  await p.close();
  assert.deepEqual(errors, []);
});

test('3D : la piste touchée est surlignée en orange sur le relief', async () => {
  const { page: p, errors } = await openApp(browser, server.url);
  await ouvrir(p);
  // traits orange larges dessinés sur le fond général quand on choisit cet élément
  const traits = await p.evaluate(() => {
    const piste = PISTES.find(x => x.n && x.c === 'b').id,
      proto = CanvasRenderingContext2D.prototype,
      stroke = proto.stroke;
    let n = 0;
    proto.stroke = function () {
      if (this.strokeStyle === '#ff8a00') n++;
      return stroke.call(this);
    };
    const compter = s => {
      n = 0;
      VUE_3D.select(s);
      return n;
    };
    const r = { piste: compter({ id: piste }), rien: compter(null) };
    proto.stroke = stroke;
    return r;
  });
  assert.ok(traits.piste > 0, 'aucun trait orange');
  assert.equal(traits.rien, 0);
  await p.click('#x3d');
  await p.close();
  assert.deepEqual(errors, []);
});
