// Détail d'une journée : remontées reconnues, descentes, temps à skis, assis et à l'arrêt.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { raconterJournee, remonteesPrises } from '../js/logique/bilan-journee.js';
import { openApp, browser, preparer, server } from './aide.mjs';

preparer();

// une pente qui monte vers le nord : 2 000 m en y = 0, 100 m de plus tous les 100 unités
const altitude = (x, y) => 2000 + y;
const lignes = [
  { n: 'Rapide', t: 'Télésiège', L: 3000, s: [0, 0, 0, 300] },
  { n: 'Voisin', t: 'Télésiège', L: 3000, s: [4, 0, 4, 300] },
  { n: 'Tapis du bas', t: 'Tapis', L: 3000, s: [0, 0, 0, 300] }
];
/** Avance en ligne droite à v m/s, un point toutes les 5 s. */
function marche(pts, x, y, v) {
  const [t0, x0, y0] = pts.at(-1),
    n = Math.max(1, Math.round((Math.hypot(x - x0, y - y0) * 10) / v / 5));
  for (let k = 1; k <= n; k++) pts.push([t0 + k * 5, x0 + ((x - x0) * k) / n, y0 + ((y - y0) * k) / n, 8]);
}
function attendre(pts, s) {
  const [t0, x0, y0] = pts.at(-1);
  // sur place, le GPS tremble de quelques mètres
  for (let k = 20; k <= s; k += 20) pts.push([t0 + k, x0 + (k % 40 ? 0.3 : -0.3), y0, 8]);
}

test('deux tours : remontée prise, descentes et temps, file d’attente à part', () => {
  const pts = [[36000, 0.5, 0, 8]];
  for (let tour = 0; tour < 2; tour++) {
    attendre(pts, 300);
    marche(pts, 0.5, 300, 5);
    marche(pts, 80, 150, 8);
    marche(pts, 0.5, 0, 8);
  }
  attendre(pts, 1200);
  const b = raconterJournee(pts, lignes, altitude);
  assert.deepEqual(b.remontees, ['Rapide', 'Rapide'], 'la plus proche des deux lignes, jamais le tapis');
  assert.equal(b.descentes, 2);
  assert.ok(Math.abs(b.assis - 1200) < 60, `assis ${b.assis}`);
  assert.ok(Math.abs(b.arret - 1800) < 90, `arrêt ${b.arret}`);
  assert.ok(Math.abs(b.ski - 850) < 90, `ski ${b.ski}`);
  // les premiers mètres d'une remontée, tout près de la gare, ne sont ni du ski ni un arrêt
  const reste = pts.at(-1)[0] - pts[0][0] - (b.ski + b.assis + b.arret + b.perdu);
  assert.ok(reste >= 0 && reste <= 60, `temps non classé : ${reste}`);
});

test('skier sous la ligne, la quitter en route, un trou du GPS', () => {
  const descente = [[0, 0, 300, 8]];
  marche(descente, 0, 0, 8);
  assert.deepEqual(remonteesPrises(descente, lignes), [], 'de haut en bas : pas une remontée');
  const quitte = [[0, 0, 0, 8]];
  marche(quitte, 0, 150, 5);
  marche(quitte, 60, 150, 5);
  marche(quitte, 0, 300, 5);
  assert.deepEqual(remonteesPrises(quitte, lignes), []);
  // funiculaire sous terre : aucun point entre les deux gares
  const trou = [
    [0, 0, 0, 8],
    [400, 0, 300, 8]
  ];
  assert.deepEqual(raconterJournee(trou, lignes, altitude).remontees, ['Rapide']);
  const perdu = raconterJournee(
    [
      [0, 200, 0, 8],
      [5000, 200, 10, 8]
    ],
    lignes,
    altitude
  );
  assert.deepEqual([perdu.perdu, perdu.ski, perdu.descentes], [5000, 0, 0]);
  assert.equal(raconterJournee([], lignes, altitude).descentes, 0);
});

test('au village : bouger sans descendre n’est pas du ski', () => {
  const pts = [[0, 200, 0, 8]];
  marche(pts, 300, 0, 5);
  const b = raconterJournee(pts, lignes, altitude);
  assert.deepEqual([b.ski, b.descentes], [0, 0]);
});

test('carnet : le détail suit un vrai trajet du domaine', async () => {
  const { page: p, errors } = await openApp(browser, server.url, { date: '2027-03-22T18:00:00+01:00' });
  const prises = await p.evaluate(async () => {
    await altitudes();
    const G = await reseau(),
      R = dijkstra(G, noeudsDuLieu(G, 'v:daille', true), noeudsDuLieu(G, 'v:claret'), 600, 3),
      S = resumerTrajet(G, R),
      pts = [];
    let t = 36000;
    for (const s of S.steps)
      for (let j = 0; j + 3 < s.pts.length; j += 2) {
        const dx = s.pts[j + 2] - s.pts[j],
          dy = s.pts[j + 3] - s.pts[j + 1],
          n = Math.max(1, Math.round(Math.hypot(dx, dy) / 3));
        for (let k = 0; k < n; k++) pts.push([(t += 6), s.pts[j] + (dx * k) / n, s.pts[j + 1] + (dy * k) / n, 8]);
      }
    ecrire('tvi3.trk.2027-03-22', pts);
    oublierTrace();
    return S.steps.filter(s => s.kind === 'l' && s.up).map(s => parId[s.id].n);
  });
  assert.ok(prises.length >= 1);
  await p.click('[data-v=vMe]');
  await p.evaluate(async () => {
    await afficherCarnet();
    for (let e = $('#carnet'); e; e = e.parentElement) if (e.tagName === 'DETAILS') e.open = true;
  });
  const detail = p.locator('#carnet details.more').first();
  await detail.locator('summary').click();
  const texte = await detail.innerText();
  assert.match(texte, new RegExp(`${prises.length} remontées?`));
  for (const n of prises) assert.ok(texte.includes(n), `${n} dans : ${texte}`);
  assert.match(texte, /À skis/);
  await p.close();
  assert.deepEqual(errors, []);
});
