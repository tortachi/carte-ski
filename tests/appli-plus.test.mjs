// Dans un vrai navigateur : pense-bête, signal SOS, boucle, trajets gardés, avis, filtres, carnet comparé, QR code.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { errors, page, preparer, ouvrir } from './aide.mjs';
preparer({ avecPage: true });

test('pense-bête : fiche médicale reprise dans SOS, dépenses partagées', async () => {
  await page.evaluate(() => {
    afficherEcran('vMe');
    $('#sPense > details').open = true;
  });
  await page.click('#pbMed > summary');
  await page.fill('#pb-allergies', 'Pénicilline <b>');
  await page.press('#pb-allergies', 'Tab');
  await page.click('#pbArgent > summary');
  for (const n of ['Ana', 'Lou']) {
    await page.fill('#pbQui', n);
    await page.press('#pbQui', 'Enter');
  }
  await page.fill('#pbQuoi', 'Courses');
  await page.fill('#pbMontant', '12,50');
  await page.click('#pbDep button');
  assert.match(await page.innerText('#pbArgent .card'), /Lou doit 6,25 € à Ana/);
  await page.click('#pbResa > summary');
  await page.fill('#pbRn', 'Le Panoramic, 4 personnes');
  await page.click('#pbR button');
  assert.match(await page.innerText('#pbResa'), /12:30\s*Le Panoramic/);
  await page.evaluate(() => afficherEcran('vSos'));
  assert.match(await page.innerText('#sosFiche'), /Pénicilline <b>/);
});
test('SOS : le signal s’allume, s’arrête, et la balise part dans le SMS', async () => {
  await page.click('#sosSignal');
  assert.ok(await page.isVisible('#dlgSignal'));
  await page.waitForFunction(() => document.querySelector('#dlgSignal').classList.contains('blanc'));
  await page.click('#signalX');
  assert.ok(await page.isHidden('#dlgSignal'));
  const { page: p, errors: e } = await ouvrir();
  await p.evaluate(() => {
    changerMA_POSITION({ x: 700, y: 800, acc: 10, t: Date.now(), la: 45.45, lo: 6.95 });
    afficherEcran('vSos');
  });
  await p.waitForSelector('#sosSms', { timeout: 8000 });
  await p.fill('#sosBalise', '12');
  assert.match(decodeURIComponent(await p.getAttribute('#sosSms', 'href')), /Balise de piste n° 12/);
  await p.close();
  assert.deepEqual(e, []);
});
test('boucle : part et revient au même endroit, par une piste à son niveau, dans le temps voulu', async () => {
  await page.evaluate(() => {
    afficherEcran('vToday');
    ouvrirItineraire();
    $('#bDet').open = true;
    $('#rFrom').value = 'v:lac';
  });
  await page.click('[data-boucle="120"]');
  await page.waitForSelector('#bOut .card', { timeout: 30000 });
  await page.click('[data-bvoir="0"]');
  assert.match(await page.evaluate(() => VUE_TRAJET.title), /^Boucle par /);
  const bouts = await page.evaluate(() => {
    const s = VUE_TRAJET.segs;
    const [a, b] = [s[0], s[s.length - 1]];
    return Math.hypot(a[0] - b[b.length - 2], a[1] - b[b.length - 1]);
  });
  assert.ok(bouts < 60, `retour à ${Math.round(bouts * 10)} m du départ`);
});
test('trajet gardé : repris d’un appui, même par une remontée', async () => {
  await page.evaluate(() => {
    afficherEcran('vToday');
    ouvrirItineraire();
    $('#rFrom').value = 'v:lac';
    $('#rTo').value = [...$('#rTo').options].find(o => o.value.startsWith('lt:')).value;
  });
  const a = await page.inputValue('#rTo');
  await page.click('[data-garder]');
  assert.match(await page.evaluate(() => localStorage.getItem('tvi3.trajets')), /"a":"lt:l:/);
  await page.evaluate(() => ($('#rTo').value = ''));
  await page.click('[data-garde="0"]');
  assert.equal(await page.inputValue('#rTo'), a);
  await page.click('[data-oublier="0"]');
  assert.equal(await page.locator('[data-garde]').count(), 0);
});
test('avis sur une piste, puis filtre « bien notées » et « faites »', async () => {
  const id = await page.evaluate(() => {
    const p = PISTES.find(x => x.n && x.pr);
    afficherEcran('vMap');
    ecrireFiche(p.id);
    $('#sheetBody .plus summary').click();
    $('#avisPiste > summary').click();
    $('[data-etoile="5"]').click();
    return p.id;
  });
  assert.match(await page.innerText('#sheetBody'), /Mon avis : ★★★★★/);
  assert.equal(await page.evaluate(i => avisPiste(i).e, id), 5);
  await page.evaluate(() => {
    fermerFiche();
    afficherEcran('vList');
  });
  await page.selectOption('#etat', 'top');
  assert.equal(await page.locator('#list .nm[data-id^="p:"]').count(), 1);
  await page.selectOption('#etat', 'faites');
  assert.match(await page.innerText('#vList'), /Aucun/);
  await page.selectOption('#etat', '');
});
test('carnet : chaque tableau s’ouvre, mot du jour gardé', async () => {
  const { page: p, errors: e } = await ouvrir();
  await p.evaluate(async () => {
    const l = REMONTEES.find(x => x.t === 'Télésiège' && x.L > 900),
      [x0, y0] = l.s,
      [x1, y1] = l.s.slice(-2),
      n = 120,
      pts = Array.from({ length: n + 1 }, (_, i) => [
        36000 + i * 4,
        x0 + ((x1 - x0) * i) / n,
        y0 + ((y1 - y0) * i) / n,
        5
      ]);
    ecrire('tvi3.trk.2027-03-20', pts);
    ecrire('tvi3.trk.2027-03-21', pts);
    await altitudes();
    afficherEcran('vMe');
    $('#sJours > details').open = true;
    await afficherCarnet();
  });
  for (const k of ['jours', 'attente', 'sejours', 'pistes']) {
    await p.click(`[data-carnet=${k}] > summary`);
    await p.waitForFunction(k => /table|enregistrez/i.test($(`[data-carnet=${k}]`).lastElementChild.innerHTML), k);
  }
  assert.equal(await p.locator('[data-carnet=jours] tbody tr').count(), 2);
  assert.equal(await p.locator('[data-carnet=sejours] tbody tr').count(), 1);
  await p.fill('[data-mot]', 'Poudre partout');
  await p.press('[data-mot]', 'Tab');
  assert.match(await p.evaluate(() => localStorage.getItem('tvi3.mots')), /Poudre partout/);
  await p.click('[data-vitesse]');
  assert.ok((await p.locator('#gTrk .trk').count()) > 0);
  await p.close();
  assert.deepEqual(e, []);
});
test('raccourcis de l’icône et QR code', async () => {
  const { page: p, errors: e } = await ouvrir();
  await p.goto(new URL('?ecran=sos', p.url()).href);
  await p.waitForSelector('#loading', { state: 'detached' });
  assert.ok(await p.isVisible('#vSos'));
  assert.doesNotMatch(p.url(), /ecran=/);
  await p.waitForFunction(() => window.__exposes);
  await p.evaluate(() => montrerQr('Essai', 'https://exemple.fr/?a=1'));
  assert.ok(await p.isVisible('#qrOut svg'));
  await p.click('#qrX');
  await p.close();
  assert.deepEqual(e, []);
});
test('aucune erreur dans la page partagée', () => assert.deepEqual(errors, []));
