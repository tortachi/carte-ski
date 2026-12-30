// Guidage : arrivée reconnue après une coupure du GPS, et quand le trajet repasse près de lui-même.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openApp, browser, preparer, server } from './aide.mjs';

preparer();

// Remontée de 2 km vers le nord (deux points), puis descente de 1,7 km le long du même câble. Unité de la carte : 10 m.
const REMONTEE = { kind: 'l', up: true, lab: 'télésiège Essai', sec: 600, L: 2000, pts: [900, 900, 900, 700] };
const DESCENTE = {
  kind: 'p',
  c: 'b',
  lab: 'Retour',
  sec: 300,
  L: 1700,
  pts: Array.from({ length: 18 }, (_, i) => [901, 700 + i * 10]).flat()
};
/** positions : [seconde, x, y] ; rend la consigne affichée après chacune. */
async function suivre(steps, positions) {
  const { page: p, errors } = await openApp(browser, server.url, { serviceWorkers: 'block' });
  const vus = await p.evaluate(
    async ([steps, positions]) => {
      navigator.geolocation.watchPosition = () => 1;
      const t0 = Date.now() - 1000e3,
        vraie = Date.now;
      const vus = [];
      let lance = false;
      for (const [s, x, y] of positions) {
        Date.now = () => t0 + s * 1000;
        changerMA_POSITION({ x, y, acc: 10, t: t0 + s * 1000 });
        if (!lance) demarrerGuidage(steps);
        else await suivreGuidage();
        lance = true;
        vus.push($('#gTxt').textContent);
      }
      Date.now = vraie;
      return vus;
    },
    [steps, positions]
  );
  await p.close();
  assert.deepEqual(errors, []);
  return vus;
}

test('GPS coupé dans la remontée, retrouvé en bas : arrivé, pas renvoyé au télésiège', async () => {
  const vus = await suivre(
    [REMONTEE, DESCENTE],
    [
      [0, 900, 899],
      [540, 900, 720],
      [900, 901, 870]
    ]
  );
  assert.match(vus[1], /Prenez ↑ télésiège Essai/);
  assert.equal(vus[2], 'Vous êtes arrivé');
});

test('même endroit, mais trop tôt pour y être arrivé : toujours dans la remontée', async () => {
  const vus = await suivre(
    [REMONTEE, DESCENTE],
    [
      [0, 900, 899],
      [90, 901, 870]
    ]
  );
  assert.match(vus[1], /Prenez ↑ télésiège Essai/);
});

test('arrivée au sommet d’une longue remontée : comptée en distance, pas en points', async () => {
  // approche en plusieurs petits points, puis une remontée de deux points
  const approche = {
    ...DESCENTE,
    lab: 'Approche',
    sec: 20,
    L: 60,
    pts: [900, 906, 900, 905, 900, 904, 900, 903, 900, 900]
  };
  const petite = { kind: 'w', lab: 'Sortie', sec: 5, L: 30, pts: [900, 700, 901, 699, 902, 698] };
  const vus = await suivre(
    [approche, REMONTEE, petite],
    [
      [0, 900, 906],
      [20, 900, 899],
      [40, 900, 880],
      [600, 902, 700]
    ]
  );
  assert.equal(vus[3], 'Vous êtes arrivé');
});

test('petite piste en épingle : arrivé, à 5 m du bout', async () => {
  const epingle = { ...DESCENTE, sec: 34, L: 142, pts: [1138, 1185, 1138, 1180, 1143, 1177, 1148, 1174, 1145, 1174] };
  const vus = await suivre(
    [epingle],
    [
      [0, 1138, 1185],
      [5, 1138, 1181],
      [34, 1144.5, 1173.8]
    ]
  );
  assert.equal(vus[2], 'Vous êtes arrivé');
});
