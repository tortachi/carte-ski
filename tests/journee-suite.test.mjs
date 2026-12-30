// « Ma journée » pendant la journée : étapes enchaînées par le guidage, recalage, envoi par lien.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { browser, openApp, preparer, pret, server } from './aide.mjs';
import { ordresPossibles } from '../js/logique/journee.js';

preparer();

const J = etapes => JSON.stringify({ de: 'home:', dep: 545, etapes });
const LAC = { v: 'v:lac', n: 'Tignes Le Lac', pause: 30, h: null };
async function ouvrir(journee, url = server.url) {
  const r = await openApp(browser, server.url, { date: '2027-03-16T09:05:00+01:00', serviceWorkers: 'block' });
  if (journee) await r.page.evaluate(j => localStorage.setItem('tvi3.journee', j), journee);
  // un simple changement de « # » ne recharge pas la page
  if (url !== server.url) await r.page.evaluate(u => history.replaceState(null, '', u), url);
  await r.page.reload();
  await pret(r.page);
  await r.page.evaluate(() => {
    navigator.geolocation.watchPosition = () => 1;
  });
  return { p: r.page, errors: r.errors };
}
const montrer = p =>
  p.evaluate(() => {
    afficherEcran('vToday');
    $('#tdItin').open = $('#jDet').open = true;
  });
const enregistree = p => p.evaluate(() => JSON.parse(localStorage.getItem('tvi3.journee')));

test('étape atteinte : elle est faite, « Guider » mène à la suivante, puis la journée se termine', async () => {
  const { p, errors } = await ouvrir(J([LAC, { v: 'v:claret', n: 'Val Claret', pause: 0, h: null }]));
  await p.evaluate(() => changerMA_POSITION({ x: 970, y: 900, acc: 8, t: Date.now() }));
  await montrer(p);
  await p.click('[data-jguide="0"]');
  // au bout du trajet
  await p.evaluate(() => {
    const q = GUIDAGE.P;
    changerMA_POSITION({ x: q.at(-2), y: q.at(-1), acc: 8, t: Date.now() });
    GUIDAGE.i = q.length / 2 - 1;
    suivreGuidage();
  });
  assert.equal(await p.textContent('#gTxt'), 'Vous êtes arrivé');
  await p.waitForSelector('#ouvUndo:not([hidden])');
  // 30 min sur place : départ à 9 h 35
  assert.match(await p.textContent('#ouvUndoT'), /Ensuite : Val Claret, départ 09:35/);
  const j = await enregistree(p);
  assert.deepEqual([j.de, j.deNom, j.dep, j.etapes.length], ['v:lac', 'Tignes Le Lac', 575, 1]);
  await p.click('#ouvUndoB');
  assert.equal(await p.evaluate(() => GUIDAGE.opt.etape), 'v:claret');
  await montrer(p);
  assert.equal(await p.inputValue('#jDe'), 'v:lac');
  await p.evaluate(() => signaler('guidage-arrive', { etape: 'home:' }));
  assert.equal((await enregistree(p)).etapes.length, 0);
  assert.equal(await p.inputValue('#jDe'), 'home:');
  // le bouton redevient « Annuler » pour les autres messages
  await p.evaluate(() => bandeauAnnuler('x', () => {}));
  assert.equal(await p.textContent('#ouvUndoB'), 'Annuler');
  await p.close();
  assert.deepEqual(errors, []);
});

test('étape sur une piste : arrivé en haut, elle reste à descendre ; en bas, elle est faite', async () => {
  const { p, errors } = await ouvrir();
  await montrer(p);
  await p.evaluate(() => choisirLieuDepuis('etape', PISTES.find(x => x.n === 'Face').id));
  await p.waitForSelector('#jBilan .btn');
  const v = (await enregistree(p)).etapes[0].v;
  await p.evaluate(etape => signaler('guidage-arrive', { etape }), v);
  assert.match(await p.textContent('#ouvUndoT'), /Face \(bas\)/);
  assert.equal((await enregistree(p)).etapes.length, 1);
  await p.evaluate(etape => signaler('guidage-arrive', { etape }), v.replace('pt:', 'pb:'));
  await p.waitForFunction(() => /Maison/.test($('#ouvUndoT').textContent));
  assert.match(await p.textContent('#jBilan'), /Retour à/);
  assert.equal((await enregistree(p)).etapes.length, 0);
  await p.close();
  assert.deepEqual(errors, []);
});

test('recaler : départ de la position, maintenant', async () => {
  const { p, errors } = await ouvrir(J([LAC]));
  await montrer(p);
  await p.waitForSelector('#jBilan .btn');
  assert.equal(await p.isVisible('#jRecaler'), false, 'sans position');
  await p.evaluate(() => {
    changerMA_POSITION({ x: 970, y: 900, acc: 8, t: Date.now() });
    signaler('heure-limite');
  });
  await p.click('#jRecaler');
  const j = await enregistree(p);
  assert.deepEqual([j.de, j.dep], ['gps:', 545]);
  assert.equal(await p.inputValue('#jDe'), 'gps:');
  await p.close();
  assert.deepEqual(errors, []);
});

test('envoyer : le lien donne la même journée sur l’autre téléphone, sans le départ', async () => {
  const { p, errors } = await ouvrir();
  await montrer(p);
  await p.evaluate(() => {
    mesPoints.push({ id: 'm9', n: 'Banc à l’ombre', t: 'banc', x: 970, y: 900, own: 1 });
    navigator.share = async d => void (window.__envoi = d);
    choisirLieuDepuis('etape', REMONTEES.find(l => l.n === 'Grande Motte').id);
    choisirLieuDepuis('etape', 'm9');
  });
  await p.click('#jEnvoyer');
  const { url, text } = await p.evaluate(() => window.__envoi);
  assert.match(text, /Grande Motte.*Banc à l’ombre/);
  assert.match(url, /#journee=/);
  assert.ok(!url.split('#')[0].includes('?'), 'rien de la journée ne part au serveur');
  await p.close();

  const b = await ouvrir('', url);
  await b.p.waitForSelector('#jListe li');
  assert.deepEqual(await b.p.locator('#jListe .jet b').allTextContents(), [
    '1. Grande Motte (haut)',
    '2. Banc à l’ombre',
    '⌂ Maison'
  ]);
  assert.equal((await enregistree(b.p)).etapes[1].v, 'xy:970,900');
  assert.equal(await b.p.evaluate(() => location.hash), '');
  await b.p.close();

  // une journée existe déjà : rien n'est perdu sans accord
  const c = await ouvrir(J([LAC]), url);
  await c.p.waitForSelector('#dlgJrnIn.on');
  await c.p.click('#jrnInNo');
  assert.equal((await enregistree(c.p)).etapes[0].v, 'v:lac');
  await c.p.close();
  const d = await ouvrir(J([LAC]), url);
  await d.p.click('#jrnInYes');
  assert.equal((await enregistree(d.p)).etapes.length, 2);
  await d.p.close();
  assert.deepEqual([errors, b.errors, c.errors, d.errors].flat(), []);
});

test('lien abîmé ou piégé : un message, la journée du téléphone reste', async () => {
  const code = x => encodeURIComponent(btoa(unescape(encodeURIComponent(JSON.stringify(x)))));
  for (const fin of [
    '%%%',
    'abc',
    code({ etapes: 3 }),
    code({
      etapes: [
        { v: 'gps:', n: 'x' },
        { v: 'lt:inconnue', n: 'y' },
        { v: 'xy:a,b', n: 'z' }
      ]
    }),
    'A'.repeat(7000)
  ]) {
    const { p, errors } = await ouvrir(J([LAC]), server.url + '#journee=' + fin);
    assert.equal((await enregistree(p)).etapes[0].v, 'v:lac', fin.slice(0, 20));
    assert.equal(await p.locator('#dlgJrnIn.on').count(), 0);
    await p.close();
    assert.deepEqual(errors, []);
  }
  const { p } = await ouvrir(J([LAC]), server.url + '#journee=' + code({ etapes: [{ v: 'v:lac', n: '<img src=x>' }] }));
  await p.waitForSelector('#dlgJrnIn.on');
  assert.equal(await p.locator('#dlgJrnIn img').count(), 0);
  await p.close();
});

test('une remontée gardée par son rang est reprise par son identifiant', async () => {
  const { p, errors } = await ouvrir(J([{ v: 'lt:3', n: 'Ancienne', pause: 0, h: null }]));
  const [v, id] = await p.evaluate(() => [lireJournee().etapes[0].v, REMONTEES[3].id]);
  assert.equal(v, 'lt:' + id);
  assert.ok(await p.evaluate(async x => noeudsDuLieu(await reseau(), x).length, v));
  await p.close();
  assert.deepEqual(errors, []);
});

test('meilleur ordre : pur calcul, comparé à tous les ordres essayés un par un', () => {
  const permutations = l =>
    l.length ? l.flatMap((x, i) => permutations(l.filter((_, k) => k !== i)).map(p => [x, ...p])) : [[]];
  // hasard répétable
  let g = 7;
  const alea = n => (g = (g * 48271) % 2147483647) % n;
  for (let essai = 0; essai < 60; essai++) {
    const n = 2 + alea(4),
      etapes = Array.from({ length: n }, () => ({ pause: alea(4) * 15, h: alea(3) ? null : 600 + alea(300) })),
      durees = Array.from({ length: n + 1 }, () =>
        Array.from({ length: n + 1 }, () => (alea(8) ? 3 + alea(50) : Infinity))
      ),
      note = ordre => {
        let de = 0,
          t = 540,
          retard = 0;
        for (const i of ordre) {
          t += durees[de][i];
          if (etapes[i].h !== null) {
            retard += Math.max(0, t - etapes[i].h);
            t = Math.max(t, etapes[i].h);
          }
          t += etapes[i].pause;
          de = i + 1;
        }
        return t + durees[de][n] + 5 * retard;
      },
      mieux = Math.min(...permutations([...etapes.keys()]).map(note)),
      [premier] = ordresPossibles(540, etapes, durees, 5);
    if (mieux === Infinity) assert.equal(premier, undefined);
    else assert.equal(note(premier), mieux);
  }
});

test('meilleur ordre : quand aucun ne permet de rentrer, l’appli le dit', async () => {
  const { p, errors } = await ouvrir(
    J([
      { ...LAC, pause: 240 },
      { v: 'v:claret', n: 'Val Claret', pause: 240, h: null }
    ])
  );
  await p.evaluate(() => {
    const j = JSON.parse(localStorage.getItem('tvi3.journee'));
    localStorage.setItem(
      'tvi3.journee',
      JSON.stringify({ ...j, dep: 960, etapes: [...j.etapes, { v: 'xy:-2900,-2900', n: 'Loin', pause: 240, h: null }] })
    );
  });
  await montrer(p);
  await p.click('#jOrdre');
  await p.waitForFunction(() => /Aucun ordre trouvé/.test($('#toast')?.textContent));
  assert.equal(await p.locator('#ouvUndo:not([hidden])').count(), 0);
  await p.close();
  assert.deepEqual(errors, []);
});

test('meilleur ordre : retour plus tôt, déjeuner à l’heure, et « Annuler » remet l’ordre', async () => {
  const E = (v, n, h = null) => ({ v, n, pause: h ? 60 : 0, h });
  const { p, errors } = await ouvrir();
  const etapes = await p.evaluate(() =>
    ['Grande Motte', 'Bellevarde', 'Toviere', 'Solaise']
      .flatMap(n => REMONTEES.find(l => l.n.normalize('NFD').replace(/\p{M}/gu, '').includes(n)) ?? [])
      .map(l => ['lt:' + l.id, l.n])
  );
  assert.ok(etapes.length >= 3, JSON.stringify(etapes));
  const j = [...etapes.map(([v, n]) => E(v, n)), E('v:claret', 'Déjeuner', 750)];
  await p.evaluate(x => localStorage.setItem('tvi3.journee', x), J(j));
  await montrer(p);
  await p.waitForSelector('#jBilan .btn, #jListe .warn');
  const t0 = Date.now();
  await p.click('#jOrdre');
  await p.waitForSelector('#ouvUndo:not([hidden])');
  const duree = Date.now() - t0;
  assert.ok(duree < 5000, `calcul en ${duree} ms`);
  assert.match(await p.textContent('#ouvUndoT'), /Ordre changé : retour à \d\d:\d\d/);
  const apres = await enregistree(p);
  assert.notDeepEqual(apres.etapes, j);
  assert.deepEqual(apres.etapes.map(e => e.n).sort(), j.map(e => e.n).sort());
  assert.equal(await p.locator('#jListe .jtard').count(), 0, 'déjeuner à l’heure');
  // déjà le meilleur : rien ne bouge
  await p.click('#jOrdre');
  await p.waitForFunction(() => /le vôtre convient/.test($('#toast')?.textContent));
  assert.deepEqual((await enregistree(p)).etapes, apres.etapes);
  await p.click('#ouvUndoB');
  assert.deepEqual(
    (await enregistree(p)).etapes.map(e => e.v),
    j.map(e => e.v)
  );
  await p.close();
  assert.deepEqual(errors, []);
});
