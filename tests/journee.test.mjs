// « Construire ma journée », préférences, pistes évitées et rythme mesuré, dans l'appli.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { browser, openApp, preparer, server } from './aide.mjs';

preparer();

const MATIN = '2027-03-16T09:05:00+01:00';
async function ouvrir(date = MATIN, stockage = {}) {
  const r = await openApp(browser, server.url, { date, serviceWorkers: 'block' });
  if (Object.keys(stockage).length) {
    await r.page.evaluate(s => Object.entries(s).forEach(([k, v]) => localStorage.setItem(k, v)), stockage);
    await r.page.reload();
    await r.page.waitForFunction(() => window.__exposes);
  }
  await r.page.evaluate(() => {
    afficherEcran('vToday');
    $('#tdItin').open = true;
  });
  return { p: r.page, errors: r.errors };
}
const remontee = (p, nom) => p.evaluate(n => REMONTEES.find(l => l.n === n).id, nom);
const trajet = async (p, de, a) => {
  await p.evaluate(
    ([x, y]) => {
      $('#rFrom').value = x;
      $('#rTo').value = y;
      $('#rOut').textContent = '';
    },
    [de, a]
  );
  await p.click('#rGo');
  await p.waitForSelector('#rOut .res, #rOut .warn');
};

test('ma journée : étapes choisies dans Chercher et depuis une fiche, heures, retour, carte', async () => {
  const { p, errors } = await ouvrir();
  await p.click('#jDet > summary');
  assert.equal(await p.isVisible('#jVide'), true);
  await p.click('#jAjout');
  assert.equal(await p.textContent('#srchT'), 'Choisir une étape');
  await p.fill('#q', 'Grande Motte');
  await p.click('#list [data-act="show"]');
  await p.waitForSelector('#jBilan .btn');
  assert.equal(await p.locator('#jListe li').count(), 2); // l'étape et la maison
  // le premier restaurant est proposé à 12 h 30, une heure
  await p.evaluate(() => ecrireFiche(POINTS.find(o => o.t === 'resto' && !o.vil && o.n === 'Edelweiss').id));
  await p.evaluate(() => $('#sheetBody [data-act="etape"]').click());
  await p.waitForFunction(() => document.querySelectorAll('#jListe li').length === 3);
  assert.equal(await p.inputValue('[data-jh="1"]'), '12:30');
  assert.equal(await p.inputValue('[data-jpause="1"]'), '60');
  await p.waitForFunction(() => /Retour à \d\d:\d\d/.test($('#jBilan').textContent));
  assert.match(await p.textContent('[data-jr="1"]'), /En avance de/);
  assert.match(await p.textContent('[data-jr="2"]'), /13:30 →/);
  await p.evaluate(() => fermerFiche());
  await p.evaluate(() => afficherEcran('vToday'));
  await p.click('#jBilan [data-jvoir="tout"]');
  assert.equal(await p.textContent('#bannerTxt'), 'Ma journée');
  assert.ok((await p.locator('#rSteps li').count()) > 5);
  // « Voir » ne lance pas le guidage ; « Guider », proposé avec une position, si
  await p.evaluate(() => {
    navigator.geolocation.watchPosition = () => 1;
    changerMA_POSITION({ x: 970, y: 900, acc: 8, t: Date.now() });
    afficherEcran('vToday');
    signaler('heure-limite');
  });
  await p.waitForSelector('[data-jguide="0"]');
  await p.click('[data-jvoir="0"]');
  assert.equal(await p.evaluate(() => GUIDAGE), null);
  await p.evaluate(() => afficherEcran('vToday'));
  await p.click('[data-jguide="0"]');
  assert.equal(await p.evaluate(() => GUIDAGE.steps.length > 0), true);
  // gardée d'une ouverture à l'autre
  await p.reload();
  await p.waitForFunction(() => window.__exposes);
  await p.evaluate(() => afficherEcran('vToday'));
  assert.equal(await p.textContent('#jSum'), '2 étapes');
  await p.close();
  assert.deepEqual(errors, []);
});

test('ma journée : trop tard pour rentrer, l’appli dit à quelle heure partir ; corriger la pause suffit', async () => {
  const { p, errors } = await ouvrir();
  const id = await remontee(p, 'Grande Motte');
  await p.evaluate(i => {
    $('#jDet').open = true;
    choisirLieuDepuis('etape', i);
  }, id);
  await p.fill('[data-jh="0"]', '17:30');
  await p.locator('[data-jh="0"]').dispatchEvent('change');
  await p.waitForSelector('[data-jr="1"] .warn');
  assert.match(await p.textContent('[data-jr="1"]'), /Pas de trajet vers la maison.*partez avant 1[456]:\d\d/s);
  await p.fill('[data-jh="0"]', '');
  await p.locator('[data-jh="0"]').dispatchEvent('change');
  await p.waitForFunction(() => /Retour à/.test($('#jBilan').textContent));
  await p.click('[data-jact="x"]');
  assert.equal(await p.locator('#jListe li').count(), 0);
  await p.close();
  assert.deepEqual(errors, []);
});

test('ma journée : une piste choisie se descend, et le stockage abîmé ne casse rien', async () => {
  const { p, errors } = await ouvrir(MATIN, {
    'tvi3.journee': '{"de":7,"dep":"x","etapes":[null,{"v":4},{"v":"v:val","n":"<b>x</b>","pause":"z","h":-3}]}',
    'tvi3.evite': '{"a":1}'
  });
  await p.click('#jDet > summary');
  await p.waitForFunction(() => document.querySelectorAll('#jListe li').length === 2);
  assert.match(await p.textContent('#jListe .jet b'), /<b>x<\/b>/);
  await p.click('#jEffacer');
  await p.evaluate(() => choisirLieuDepuis('etape', PISTES.find(x => x.n === 'Face').id));
  await p.waitForSelector('#jBilan .btn');
  assert.match(await p.textContent('[data-jr="0"]'), /Descente de la piste/);
  await p.close();
  assert.deepEqual(errors, []);
});

test('préférence : plus de descente, avec le temps ajouté et le retour au plus rapide', async () => {
  const { p, errors } = await ouvrir();
  await trajet(p, 'v:daille', 'v:claret');
  const court = await p.textContent('#rOut .big');
  await p.click('#rOpt > summary');
  await p.selectOption('#rGout', 'descente');
  await p.waitForSelector('#rRapide');
  assert.match(await p.textContent('#rOut .alt'), /Plus de descente : \+\d+ m de descente, \+\d+ min/);
  assert.notEqual(await p.textContent('#rOut .big'), court);
  assert.match(await p.textContent('#rOptSum'), /plus de descente/);
  await p.click('#rRapide');
  await p.waitForFunction(t => $('#rOut .big')?.textContent === t, court);
  assert.equal(await p.locator('#rRapide').count(), 0);
  await p.close();
  assert.deepEqual(errors, []);
});

test('éviter : depuis le trajet, il change ; remettre le rend ; l’heure limite ne bouge pas', async () => {
  const { p, errors } = await ouvrir();
  await trajet(p, 'v:daille', 'v:claret');
  const limite = () =>
    p.evaluate(async () => {
      const G = await reseau();
      return dernierDepart(G, noeudsDuLieu(G, 'v:claret', true), noeudsDuLieu(G, 'v:daille'), 2);
    });
  const avant = await limite();
  await p.click('#rEviter > summary');
  const b = p.locator('#rEviter [data-evite]').first(),
    id = await b.getAttribute('data-evite');
  await b.click();
  await p.waitForFunction(
    i => $('#rOut .res') && !document.querySelector(`#rOut .steps [data-id="${CSS.escape(i)}"]`),
    id
  );
  assert.deepEqual(await limite(), avant);
  assert.match(await p.textContent('#rOptSum'), /1 évitée/);
  await p.click('#rOpt > summary');
  await p.click('#rEvites [data-evite]');
  await p.waitForFunction(i => document.querySelector(`#rOut .steps [data-id="${CSS.escape(i)}"]`), id);
  await p.close();
  assert.deepEqual(errors, []);
});

test('éviter : sans autre chemin, le trajet reste affiché et l’appli le dit', async () => {
  const { p, errors } = await ouvrir();
  const i = await p.evaluate(() => {
    const k = REMONTEES.findIndex(l => l.n === 'Grande Motte');
    localStorage.setItem('tvi3.evite', JSON.stringify([REMONTEES[k].id]));
    return k;
  });
  await trajet(p, 'v:claret', 'lt:' + i);
  assert.match(await p.textContent('#rOut'), /Impossible d’éviter Grande Motte/);
  assert.equal(await p.isVisible('#rShow'), true);
  await p.close();
  assert.deepEqual(errors, []);
});

test('rythme mesuré d’après une trace, puis choix à la main', async () => {
  const { p, errors } = await ouvrir();
  await p.evaluate(() => {
    afficherEcran('vMe');
    document.querySelectorAll('#sReg details').forEach(d => (d.open = true));
  });
  await p.click('#sRythme');
  await p.waitForFunction(() => /Aucune descente/.test($('#sRythmeT').textContent));
  await p.evaluate(() => {
    // de longues bleues descendues à 14 km/h, au lieu des 20 du calcul
    const points = [];
    let t = 36000;
    for (const q of PISTES.filter(x => x.c === 'b' && x.L > 2000 && x.dz > 200).slice(0, 5)) {
      const s = q.s.reduce((a, b) => (b.length > a.length ? b : a));
      t += 600;
      for (let i = 0; i < s.length; i += 2) {
        const [x, y] = i ? [s[i - 2], s[i - 1]] : [s[i], s[i + 1]],
          n = Math.max(1, Math.ceil(Math.hypot(s[i] - x, s[i + 1] - y) / 4)); // un point tous les 40 m
        for (let k = 1; k <= n; k++) {
          t += (Math.hypot(s[i] - x, s[i + 1] - y) * 10) / n / (14 / 3.6);
          points.push([t, x + ((s[i] - x) * k) / n, y + ((s[i + 1] - y) * k) / n, 5]);
        }
      }
    }
    remettreTrace('2027-03-15', points);
  });
  await p.click('#sRythme');
  await p.waitForFunction(() => /mesuré|Pas encore/.test($('#sRythmeT').textContent) && !$('#sRythme').disabled);
  assert.match(await p.textContent('#sRythmeT'), /mesuré ×0,\d+/);
  const pace = await p.evaluate(() => REGLAGES.pace);
  assert.ok(pace >= 0.6 && pace <= 0.8, String(pace));
  assert.equal(await p.locator('#sPace [aria-pressed="true"]').count(), 0);
  await p.reload();
  await p.waitForFunction(() => window.__exposes);
  assert.equal(await p.evaluate(() => REGLAGES.pace), pace);
  await p.evaluate(() => {
    afficherEcran('vMe');
    document.querySelectorAll('#sReg details').forEach(d => (d.open = true));
  });
  await p.click('#sPace [data-p="1"]');
  assert.deepEqual(await p.evaluate(() => [REGLAGES.pace, REGLAGES.paceMesure]), [1, false]);
  await p.close();
  assert.deepEqual(errors, []);
});

test('remontées fermées : descente trouvée au pied des Merles, chemin à pied au Manchet', async () => {
  const { p, errors } = await ouvrir('2027-03-16T18:10:00+01:00');
  const conseil = nom =>
    p.evaluate(async n => {
      const { encoreEnHautHTML } = await import(new URL('js/trajet/encore-en-haut.js', document.baseURI).href),
        G = await reseau(),
        b = G.lift[REMONTEES.findIndex(l => l.n === n)][0];
      changerMA_POSITION({ x: G.X[2 * b], y: G.X[2 * b + 1], acc: 8, t: Date.now() });
      return String(encoreEnHautHTML(G)).replace(/\s+/g, ' ');
    }, nom);
  assert.match(await conseil('Merles'), /Descendez d’abord/);
  const manchet = await conseil('Manchet Express');
  assert.match(manchet, /chemin piéton du Manchet.*environ \d+ min/);
  assert.match(manchet, /data-enhaut="sos"/);
  await p.close();
  assert.deepEqual(errors, []);
});
