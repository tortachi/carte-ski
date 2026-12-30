// « Ma journée » pendant la journée : étapes enchaînées par le guidage, recalage, envoi par lien.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { browser, openApp, preparer, server } from './aide.mjs';

preparer();

const J = etapes => JSON.stringify({ de: 'home:', dep: 545, etapes });
const LAC = { v: 'v:lac', n: 'Tignes Le Lac', pause: 30, h: null };
async function ouvrir(journee, url = server.url) {
  const r = await openApp(browser, server.url, { date: '2027-03-16T09:05:00+01:00', serviceWorkers: 'block' });
  if (journee) await r.page.evaluate(j => localStorage.setItem('tvi3.journee', j), journee);
  // un simple changement de « # » ne recharge pas la page
  if (url !== server.url) await r.page.evaluate(u => history.replaceState(null, '', u), url);
  await r.page.reload();
  await r.page.waitForFunction(() => window.__exposes);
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
