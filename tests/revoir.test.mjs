// « Revoir la journée » : la trace devient un film court, puis se rejoue sur la carte.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { filmer, imageDuFilm } from '../js/logique/revoir.js';
import { openApp, browser, preparer, server } from './aide.mjs';

preparer();

/** Descente de 10 min, repas d'une heure, puis dix minutes de ski. */
function journee() {
  const pts = [];
  let x = 900,
    y = 900;
  for (let s = 0; s < 4800; s += 10) {
    const ski = s < 600 || s >= 4200;
    if (ski) x += 10; // 10 m/s
    pts.push([36000 + s, x + (ski ? 0 : (s % 20) / 100), y, 8]);
  }
  return pts;
}

test('film : le repas est resserré, l’heure reste juste', () => {
  const pts = journee(),
    film = filmer(pts);
  assert.ok(film.tot < 1300, `une heure d'arrêt gardée : ${film.tot}`);
  assert.ok(film.duree >= 15 && film.duree <= 90);
  const debut = imageDuFilm(film, 0),
    fin = imageDuFilm(film, 1);
  assert.equal(debut.sec, 36000);
  assert.equal(fin.sec, pts.at(-1)[0]);
  assert.equal(fin.i, pts.length - 1);
  assert.equal(Math.round(imageDuFilm(film, 0.2).kmh), 36);
  for (let f = 0, avant = 0; f <= 1; f += 0.01) {
    const { sec } = imageDuFilm(film, f);
    assert.ok(sec >= avant, 'le temps ne recule jamais');
    avant = sec;
  }
});

test('film : trace trop courte, sans durée ou avec un saut du GPS', () => {
  assert.equal(filmer([]), null);
  assert.equal(filmer([[1, 2, 3]]), null);
  assert.equal(
    filmer([
      [1, 2, 3],
      [1, 5, 3]
    ]),
    null
  );
  const film = filmer([
    [0, 0, 0],
    [10, 900, 0],
    [4000, 900, 50]
  ]);
  assert.equal(film.tot, 30, 'trou de plus d’une heure resserré');
  assert.equal(imageDuFilm(film, 0).kmh, null, '900 m/s : pas de vitesse affichée');
});

test('carnet : « Revoir la journée » joue, se règle au curseur, se ferme', async () => {
  const { page: p, errors } = await openApp(browser, server.url, { date: '2027-03-22T18:00:00+01:00' });
  await p.evaluate(async () => {
    await altitudes();
    const s = PISTES.filter(x => x.n && x.s.length === 1 && x.c === 'b').sort((a, b) => b.L - a.L)[0].s[0],
      pts = [];
    for (let i = 0; i < s.length; i += 2) pts.push([36000 + i * 8, s[i], s[i + 1], 8]);
    ecrire('tvi3.trk.2027-03-22', pts);
    oublierTrace();
  });
  await p.click('[data-v=vMe]');
  await p.evaluate(() => {
    afficherCarnet();
    for (let e = $('#carnet'); e; e = e.parentElement) if (e.tagName === 'DETAILS') e.open = true;
  });
  await p.click('[data-act=trkfilm]');
  await p.waitForSelector('#revoir.on');
  assert.match(await p.textContent('#rvTxt'), /^10[  ]?[h:]/);
  await p.waitForFunction(() => Number($('#rvPos').value) > 20);
  assert.equal(await p.locator('#gRevoir path').count(), 3);
  // au curseur : la lecture s'arrête là où l'on a touché
  await p.evaluate(() => {
    $('#rvPos').value = '500';
    $('#rvPos').dispatchEvent(new Event('input'));
  });
  assert.equal(await p.textContent('#rvP'), 'Lire');
  assert.match(await p.textContent('#rvTxt'), /km\/h · .*m$/);
  assert.ok(await p.textContent('#rvPiste'), 'nom de la piste descendue');
  await p.click('#rvS');
  await p.click('#rvS');
  assert.equal(await p.textContent('#rvS'), '×4');
  await p.click('#rvP');
  await p.waitForFunction(() => $('#rvP').textContent === 'Lire' && $('#rvPos').value === '1000', null, {
    timeout: 20000
  });
  await p.click('#rvX');
  assert.equal(await p.locator('#revoir').isVisible(), false);
  assert.equal(await p.locator('#gRevoir path').count(), 0);
  await p.close();
  assert.deepEqual(errors, []);
});
