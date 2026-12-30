// Bugs trouvés à la revue générale : SOS imprécis, retour sans GPS, traces perdues ou supprimées, ancien trajet
// affiché, fiche « Ma position », stockage muet au démarrage. Dans un vrai navigateur.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ouvrir, preparer, pret } from './aide.mjs';

preparer();
// GPS simulé au bas de la télécabine des Boisses : capter(précision, décalage en latitude), perdre()
async function avecGps(opt) {
  const r = await ouvrir(opt);
  await r.page.evaluate(async () => {
    const n = (await reseau()).lift[REMONTEES.findIndex(l => /Boisses/.test(l.n))][0],
      [longitude, latitude] = deprojeter(RESEAU.X[2 * n], RESEAU.X[2 * n + 1]);
    let recue, erreur;
    Object.defineProperty(navigator.geolocation, 'watchPosition', {
      configurable: true,
      value: (a, b) => ((recue = a), (erreur = b), 1)
    });
    window.capter = (accuracy = 8, dLat = 0) =>
      recue({ coords: { latitude: latitude + dLat, longitude, accuracy }, timestamp: Date.now() });
    window.perdre = () => erreur({ code: 3 });
    demarrerGps();
  });
  return r;
}

test('SOS : un point nettement plus précis, ou loin de l’affiché, remplace la position et le SMS', async () => {
  const { page: p, errors } = await avecGps();
  const sms = precision =>
    p.waitForFunction(
      t => decodeURIComponent($('#sosPos a[href^="sms:"]')?.getAttribute('href') || '').includes(t),
      `(±${precision} m)`,
      { timeout: 8000 }
    );
  await p.evaluate(() => {
    capter(900); // position déjà là à l'ouverture : pas de minuterie de recherche qui redessinerait l'écran
    afficherEcran('vSos');
  });
  await sms(900);
  await p.evaluate(() => capter(5, -0.0063));
  await sms(5);
  // un point à peine différent ne redessine rien : les boutons ne changent pas sous le doigt
  const memeBouton = await p.evaluate(async () => {
    const b = $('#sosShare');
    capter(4, -0.0063);
    await new Promise(r => setTimeout(r, 1800));
    return b === $('#sosShare');
  });
  assert.equal(memeBouton, true);
  await p.evaluate(() => capter(12, -0.009)); // 300 m plus loin
  await sms(12);
  await p.close();
  assert.deepEqual(errors, []);
});

test('retour : GPS perdu, « Créer le trajet retour » part de la dernière position connue', async () => {
  const { page: p, errors } = await avecGps({ date: '2027-03-22T15:00:00+01:00' });
  await p.evaluate(() => {
    REGLAGES.home = 'valdaille';
    capter();
    perdre();
    afficherEcran('vToday');
    $('[data-tact=homego]').click();
  });
  await p.waitForFunction(() => $('#rOut .steps li'), null, { timeout: 8000 });
  assert.match(await p.evaluate(() => $('#rFrom').selectedOptions[0].text), /Dernière position connue/);
  await p.close();
  assert.deepEqual(errors, []);
});

test('trace GPS : écriture IndexedDB refusée, aucun point perdu après un rechargement', async () => {
  const { page: p } = await ouvrir();
  const r = await p.evaluate(async () => {
    const attendre = () => new Promise(r => setTimeout(r, 300)),
      point = k =>
        ajouterPoint({
          coords: { latitude: 45.45 + k * 1e-3, longitude: 6.95, accuracy: 5 },
          timestamp: Date.now() + k * 30000
        });
    point(0);
    await attendre();
    for (let k = 1; k < 20; k++) point(k);
    const vrai = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...a) {
      const q = vrai.apply(this, a);
      this.transaction.abort();
      return q;
    };
    ecrireTrace();
    await attendre();
    return { avis: $('#toast').textContent };
  });
  assert.match(r.avis, /Mémoire du téléphone pleine/);
  await p.reload();
  await pret(p);
  assert.equal(await p.evaluate(() => lireTrace(aujourdhui()).length), 20);
  await p.close();
});

test('stockage : base fermée longtemps, l’appli prévient, refuse un import, puis enregistre tout à la réouverture', async () => {
  const { page: p, errors } = await ouvrir();
  const r = await p.evaluate(async () => {
    const vraiDelai = window.setTimeout,
      attendre = ms => new Promise(r => vraiDelai(r, ms)),
      vrai = IDBFactory.prototype.open;
    // les pauses entre deux essais (1 à 60 s) passent cent fois plus vite
    window.setTimeout = (f, d, ...a) => vraiDelai(f, d >= 1000 ? d / 100 : d, ...a);
    // le navigateur ferme la base (une version 2 la réclame) et refuse de la rouvrir
    const autre = vrai.call(indexedDB, 'carte-ski', 2);
    IDBFactory.prototype.open = () => {
      throw new Error('fermée');
    };
    await new Promise(r => (autre.onsuccess = r));
    autre.result.close();
    await attendre(1500);
    const avis = $('#toast').textContent,
      journal = lire('tvi3.err', []).map(e => e.c);
    ecrire('tvi3.trk.2027-03-20', [[1, 2, 3]]);
    const data = { 'tvi3.trk.2027-03-21': '[[1,2,3]]' };
    await choisirSauvegarde(new File([JSON.stringify({ app: 'carte-ski', v: 1, data })], 's.json'));
    await appliquerSauvegarde('merge');
    const refus = $('#toast').textContent;
    // la base répond de nouveau, bien après les cinq premiers essais
    IDBFactory.prototype.open = function (nom) {
      return vrai.call(this, nom);
    };
    await attendre(1500);
    const base = await new Promise(r => {
      const q = vrai.call(indexedDB, 'carte-ski');
      q.onsuccess = () => r(q.result);
    });
    const jour = await new Promise(r => {
      const q = base.transaction('kv').objectStore('kv').get('tvi3.trk.2027-03-20');
      q.onsuccess = () => r(q.result);
    });
    base.close();
    return { avis, journal, refus, jour, coupee: baseCoupee() };
  });
  assert.match(r.avis, /ne s’enregistrent plus/);
  assert.deepEqual(r.journal, ['stockage']);
  assert.match(r.refus, /Import impossible/);
  assert.equal(r.jour, '[[1,2,3]]');
  assert.equal(r.coupee, false);
  await p.close();
  assert.deepEqual(errors, []);
});

test('trace GPS : supprimée par erreur, « Annuler » la remet', async () => {
  const { page: p, errors } = await ouvrir();
  const r = await p.evaluate(async () => {
    const d = '2027-03-21',
      n = () => lireTrace(d).length;
    ecrire('tvi3.trk.' + d, [
      [36000, 700, 700],
      [36010, 705, 705],
      [36020, 710, 712]
    ]);
    afficherEcran('vMe');
    await afficherCarnet();
    $('[data-act=trkdel]').click();
    return { supprimee: n(), bandeau: !$('#ouvUndo').hidden };
  });
  assert.deepEqual(r, { supprimee: 0, bandeau: true });
  await p.click('#ouvUndoB'); // vrai appui : le bouton n'est caché par rien
  assert.equal(await p.evaluate(() => lireTrace('2027-03-21').length), 3);
  await p.waitForSelector('[data-act=trkdel]', { state: 'attached' });
  await p.close();
  assert.deepEqual(errors, []);
});

test('le plus proche : « Y aller » sans trajet possible ne montre pas l’ancien trajet', async () => {
  const { page: p, errors } = await avecGps();
  const r = await p.evaluate(async () => {
    $('#rFrom').value = 'home:';
    $('#rTo').value = 'v:lac';
    const trouve = await calculerTrajet();
    const o = POINTS.find(o => o.t === 'resto' && o.n);
    MA_POSITION = { x: o.x, y: o.y, acc: 5, t: Date.now() };
    allerAuPlusProche(o.id);
    await new Promise(r => setTimeout(r, 800));
    return { trouve, message: $('#rOut').textContent, carte: $('#vMap').classList.contains('on') };
  });
  await p.close();
  assert.equal(r.trouve, true);
  assert.match(r.message, /au même endroit/);
  assert.equal(r.carte, false);
  assert.deepEqual(errors, []);
});

test('fiche « Ma position » : lue par les lecteurs d’écran, et pas remplacée par la fiche d’avant', async () => {
  const { page: p, errors } = await avecGps();
  const r = await p.evaluate(async () => {
    capter();
    afficherEcran('vMap');
    ouvrirFiche(REMONTEES.find(l => /Tovi/.test(l.n)).id);
    fermerFiche();
    ouvrirFiche('me');
    const cache = $('#sheet').getAttribute('aria-hidden');
    signalerRemontee(REMONTEES[3].id, 'f');
    await new Promise(r => setTimeout(r, 200));
    return { cache, titre: $('#sheetBody h3').textContent };
  });
  await p.close();
  assert.equal(r.cache, 'false');
  assert.match(r.titre, /Ma position/);
  assert.deepEqual(errors, []);
});

test('démarrage : IndexedDB muet, l’appli s’ouvre quand même ; les traces sont réunies au lancement suivant', async () => {
  const { page: p, errors } = await ouvrir({ serviceWorkers: 'allow' });
  await p.evaluate(async () => {
    ecrire('tvi3.trk.' + aujourdhui(), [
      [100, 1, 1],
      [200, 2, 2],
      [300, 3, 3]
    ]);
    await new Promise(r => setTimeout(r, 200));
    sessionStorage.setItem('muet', '1');
  });
  await p.addInitScript(() => {
    // sur le prototype : WebKit peut recréer l'objet indexedDB, et la fonction posée dessus serait perdue
    if (sessionStorage.getItem('muet')) IDBFactory.prototype.open = () => /** @type {any} */ ({});
  });
  await p.reload();
  await pret(p);
  assert.match(await p.evaluate(() => $('#toast').textContent), /Journées GPS illisibles/);
  // la suite de la journée va dans localStorage, avec sa file d'attente
  await p.evaluate(() => {
    ecrire('tvi3.trk.' + aujourdhui(), [[400, 4, 4]]);
    ecrire('tvi3.trkq.' + aujourdhui(), { k: 1, a: [[500, 5, 5]] });
    sessionStorage.removeItem('muet');
  });
  await p.reload();
  await pret(p);
  assert.deepEqual(await p.evaluate(() => lireTrace(aujourdhui()).map(x => x[0])), [100, 200, 300, 400, 500]);
  await p.close();
  assert.deepEqual(errors, []);
});
