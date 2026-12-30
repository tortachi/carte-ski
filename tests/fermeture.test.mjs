// Remontées fermées et skieur encore en montagne : où descendre, qui appeler, et plus de remontée conseillée.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { browser, openApp, preparer, server } from './aide.mjs';

preparer();
// Appli ouverte à cette heure, position au milieu d'une piste, maison à Tignes Le Lac
const ouvrir = async (heure, piste, niveau = 3) => {
  const r = await openApp(browser, server.url, { date: `2027-03-16T${heure}:00+01:00`, serviceWorkers: 'block' });
  await r.page.evaluate(
    ([nom, lvl]) => {
      navigator.geolocation.watchPosition = () => 1;
      REGLAGES.home = 'lac';
      REGLAGES.lvl = lvl;
      const s = PISTES.find(q => q.n === nom).s[0],
        k = Math.floor(s.length / 4) * 2;
      changerMA_POSITION({ x: s[k], y: s[k + 1], acc: 10, t: Date.now() });
    },
    [piste, niveau]
  );
  return r;
};
const rentrer = p =>
  p.evaluate(async () => {
    const { calculerTrajetMaintenant } = await import(new URL('js/trajet/resultat.js', document.baseURI).href);
    afficherEcran('vToday');
    $('#rFrom').value = 'gps:';
    $('#rTo').value = 'home:';
    await calculerTrajetMaintenant();
    return $('#rOut').textContent.replace(/\s+/g, ' ');
  });
const derniere = p =>
  p.evaluate(async () => {
    const { calculerDerniereDescente } = await import(new URL('js/ski/derniere-descente.js', document.baseURI).href);
    $('#tdLast')?.remove();
    const o = document.createElement('div');
    o.id = 'tdLast';
    $('#vToday').append(o);
    await calculerDerniereDescente();
    return $('#tdLast').textContent.replace(/\s+/g, ' ').trim();
  });
const fermer = async ({ page, errors }) => {
  await page.close();
  assert.deepEqual(errors, []);
};

test('encore en haut côté Val d’Isère, plus de train : l’appli dit où descendre, et montre la descente', async () => {
  const r = await ouvrir('18:10', 'Moutons');
  const t = await rentrer(r.page);
  assert.match(t, /Descendez d’abord à La Daille : environ \d+ min, sans remontée/);
  assert.match(t, /taxi/);
  assert.doesNotMatch(t, /demain matin/); // pas de trajet pour demain à qui est encore en haut
  await r.page.evaluate(() => document.querySelector('#rOut [data-enhaut=daille]').click());
  await r.page.waitForSelector('#rOut .steps', { state: 'attached' });
  const descente = await r.page.evaluate(() => ({
    vers: $('#rTo').value,
    t: $('#rOut').textContent.replace(/\s+/g, ' ')
  }));
  assert.equal(descente.vers, 'v:daille');
  assert.match(descente.t, /arrivée 18:2\d/);
  await fermer(r);
});

test('niveau bleu, descente par une rouge ou une noire : c’est écrit, et le trajet montré la prend', async () => {
  const r = await ouvrir('18:10', 'Pyramides', 1);
  const t = await rentrer(r.page);
  assert.match(t, /Descendez d’abord au Fornet : environ \d+ min, sans remontée, en passant par une rouge/);
  await r.page.evaluate(() => document.querySelector('#rOut [data-niveau]').click());
  await r.page.waitForSelector('#rOut .steps', { state: 'attached' });
  assert.equal(await r.page.evaluate(() => REGLAGES.lvl), 1); // le réglage ne change pas
  await fermer(r);
});

test('coincé en haut, aucune descente vers un village : SOS, pas un taxi', async () => {
  const r = await ouvrir('16:50', 'Traversée des Arses');
  const t = await rentrer(r.page);
  assert.match(t, /Vous êtes encore en montagne.*Prévenez le secours des pistes/);
  assert.doesNotMatch(t, /taxi/);
  await r.page.evaluate(() => document.querySelector('#rOut [data-enhaut=sos]').click());
  assert.ok(await r.page.evaluate(() => $('#vSos').classList.contains('on')));
  await fermer(r);
});

test('retour du glacier de la Grande Motte : la piste finit aux Lanches, à cinq minutes à pied de Val Claret', async () => {
  const r = await ouvrir('16:50', 'Rimaye');
  const t = await r.page.evaluate(async () => {
    const { encoreEnHautHTML } = await import(new URL('js/trajet/encore-en-haut.js', document.baseURI).href);
    const G = await reseau();
    REGLAGES.home = 'claret';
    return {
      conseil: String(encoreEnHautHTML(G)),
      retour: dernierDepart(G, noeudsDuLieu(G, 'gps:', true), noeudsDuLieu(G, 'home:'), 3)
    };
  });
  assert.match(t.conseil, /Descendez d’abord à Val Claret/);
  assert.equal(t.retour.free, true); // sans remontée : pas d'heure limite
  assert.match(await rentrer(r.page), /arrivée 1[67]:\d\d/);
  await fermer(r);
});

test('heure limite passée : la carte « Rentrer » le dit, au lieu de « Partir avant 16:29 »', async () => {
  const r = await ouvrir('18:10', 'Rimaye');
  await r.page.evaluate(() => {
    afficherEcran('vMap');
    afficherEcran('vToday');
  });
  await r.page.waitForFunction(() => $('#tdDeadR .big'));
  const t = await r.page.evaluate(() => $('#tdHome').textContent.replace(/\s+/g, ' '));
  assert.match(t, /Dernier départ à 16:\d\d : passé/);
  assert.match(t, /Descendez d’abord à Val Claret/);
  assert.doesNotMatch(t, /[Pp]artir avant/);
  await fermer(r);
});

test('au village le soir : aucun conseil de descente', async () => {
  const { page, errors } = await openApp(browser, server.url, { date: '2027-03-16T23:50:00+01:00' });
  await page.evaluate(async () => {
    navigator.geolocation.watchPosition = () => 1;
    const G = await reseau(),
      n = noeudsDuLieu(G, 'v:val')[0];
    changerMA_POSITION({ x: G.X[2 * n] + 10, y: G.X[2 * n + 1] + 10, acc: 10, t: Date.now() });
    REGLAGES.home = 'lac';
  });
  assert.doesNotMatch(await rentrer(page), /encore en montagne|Descendez d’abord/);
  await fermer({ page, errors });
});

test('dernière descente : une remontée quand elle tourne, le retour direct après la fermeture', async () => {
  const [avant, apres] = await Promise.all([ouvrir('14:00', 'Perce-Neige'), ouvrir('16:50', 'Perce-Neige')]);
  assert.match(await derniere(avant.page), /^Par .*Partez d'ici au plus tard à 1[56]:\d\d pour prendre/);
  const t = await derniere(apres.page);
  assert.match(t, /^Plus de remontée à prendre : rentrez à skis d'ici, [\d,]+ km de pistes/);
  await Promise.all([fermer(avant), fermer(apres)]);
});
