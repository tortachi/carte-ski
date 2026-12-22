// Une journée de ski du début à la fin : départ, descente suivie au GPS, signal perdu, appli rechargée par Safari,
// arrêt, piste cochée, carnet et export GPX. Vrais boutons ; seuls la puce GPS et l'heure sont simulées.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { lancerNavigateur, openApp, pret, serve } from './aide.mjs';

let server, browser;
before(async () => {
  server = await serve();
  browser = await lancerNavigateur();
});
after(async () => {
  await browser?.close();
  server?.close();
});

const DEBUT = Date.parse('2027-03-22T14:00:00+01:00');

test('journée : descente enregistrée malgré les coupures, piste cochée, carnet rempli, GPX exact', async () => {
  const { page: p, errors } = await openApp(browser, server.url, { date: '2027-03-22T14:00:00+01:00' });
  // puce GPS simulée, qui survit au rechargement de la page
  await p.addInitScript(() => {
    Object.defineProperty(navigator.geolocation, 'watchPosition', {
      configurable: true,
      value: (recue, erreur) => ((window.gps = { recue, erreur }), 1)
    });
    Object.defineProperty(navigator, 'canShare', { configurable: true, value: undefined });
  });
  await p.reload();
  await pret(p);

  // une piste d'un seul tenant, longue, descendue du haut vers le bas : un point tous les 35 m environ
  const { id, nom, points } = await p.evaluate(async () => {
    await altitudes();
    const longueur = s => {
      let t = 0;
      for (let i = 2; i < s.length; i += 2) t += Math.hypot(s[i] - s[i - 2], s[i + 1] - s[i - 1]);
      return t * 10;
    };
    const piste = PISTES.filter(x => x.n && x.s.length === 1 && x.c === 'b').sort(
        (a, b) => longueur(b.s[0]) - longueur(a.s[0]) || (a.id < b.id ? -1 : 1)
      )[0],
      s = piste.s[0],
      pts = [];
    for (let i = 2; i < s.length; i += 2) {
      const l = Math.hypot(s[i] - s[i - 2], s[i + 1] - s[i - 1]),
        n = Math.max(1, Math.round(l / 3.5));
      for (let k = 0; k < n; k++)
        pts.push([s[i - 2] + ((s[i] - s[i - 2]) * k) / n, s[i - 1] + ((s[i + 1] - s[i - 1]) * k) / n]);
    }
    const [h1, h2] = [pts[0], pts.at(-1)].map(q => altitudeEn(q[0], q[1]));
    if (h1 < h2) pts.reverse();
    return { id: piste.id, nom: piste.n, points: pts };
  });
  assert.ok(points.length > 40, 'piste assez longue pour l’essai');

  let t = DEBUT;
  const attendre = async s => p.clock.setFixedTime(new Date((t += s * 1000)));
  const capter = (q, precision = 6) =>
    p.evaluate(
      ([x, y, accuracy]) => {
        const [longitude, latitude] = deprojeter(x, y);
        gps.recue({ coords: { latitude, longitude, accuracy }, timestamp: Date.now() });
      },
      [...q, precision]
    );
  const descendre = async liste => {
    for (const q of liste) {
      await attendre(4);
      await capter(q);
    }
  };
  const nombre = () => p.evaluate(() => lireTrace(aujourdhui()).length);

  // départ
  await p.click('[data-v=vMap]');
  await p.click('#trkMap');
  assert.match(await p.textContent('#trkMap'), /Arrêter la trace/);
  const tiers = Math.floor(points.length / 3);
  await descendre(points.slice(0, tiers));
  assert.equal(await nombre(), tiers);

  // signal perdu, puis position trop imprécise : rien de faux n'entre dans la trace
  await p.evaluate(() => gps.erreur({ code: 3 }));
  await attendre(40);
  await capter([points[tiers][0] + 60, points[tiers][1]], 90);
  assert.equal(await nombre(), tiers);
  await descendre(points.slice(tiers, 2 * tiers));

  // Safari recharge l'appli : l'enregistrement reprend seul, sans point perdu
  await p.reload();
  await pret(p);
  await p.waitForFunction(() => window.gps);
  assert.equal(await nombre(), 2 * tiers);
  assert.match(await p.textContent('#trkMap'), /Arrêter la trace/);
  await descendre(points.slice(2 * tiers));
  assert.equal(await nombre(), points.length);

  // l'heure limite du retour est calculée depuis cette position
  await p.evaluate(() => verifierRetour(true));
  const retour = await p.evaluate(() => ({ cachee: $('#retPill').hidden, texte: $('#retPill').textContent }));
  assert.equal(retour.cachee, false);
  assert.match(retour.texte, /partir avant 1[4-7]:\d\d/);

  // arrêt : la piste est reconnue et cochée
  await p.click('[data-v=vMap]');
  await p.click('#trkMap');
  await p.waitForFunction(i => faites.has(i), id);
  assert.match(await p.textContent('#trkMap'), /● Trace/);

  // carnet, après un nouveau démarrage : la journée est là, avec ses chiffres
  await p.reload();
  await pret(p);
  await p.click('[data-v=vMe]');
  await p.waitForSelector('#carnet [data-act=trkgpx]', { state: 'attached' });
  await p.evaluate(() => {
    for (let e = $('#carnet'); e; e = e.parentElement) if (e.tagName === 'DETAILS') e.open = true;
  });
  const carnet = await p.textContent('#carnet');
  assert.ok(carnet.includes(nom), 'la piste descendue');
  const vitesse = Number(carnet.match(/max (\d+) km\/h/)[1]);
  assert.ok(vitesse > 15 && vitesse < 45, `vitesse plausible : ${vitesse} km/h pour 35 m toutes les 4 s`);

  // export GPX : tous les points, dans l'ordre, au bon endroit et à la bonne heure
  const [fichier] = await Promise.all([p.waitForEvent('download'), p.click('#carnet [data-act=trkgpx]')]);
  assert.equal(fichier.suggestedFilename(), 'ski-2027-03-22.gpx');
  const gpx = readFileSync(await fichier.path(), 'utf8');
  const lus = [...gpx.matchAll(/<trkpt lat="([\d.]+)" lon="([\d.]+)"><ele>(\d+)<\/ele><time>([^<]+)<\/time>/g)];
  assert.equal(lus.length, points.length);
  const heures = lus.map(m => Date.parse(m[4]));
  assert.equal(heures[0], DEBUT + 4000);
  assert.ok(heures.every((h, i) => !i || h > heures[i - 1]));
  assert.ok(lus.every(m => +m[3] > 1300 && +m[3] < 3700));
  const ecart = await p.evaluate(
    ([l, q]) =>
      Math.max(
        ...l.map(([la, lo], i) => {
          const [x, y] = projeter(lo, la);
          return Math.hypot(x - q[i][0], y - q[i][1]) * 10;
        })
      ),
    [lus.map(m => [+m[1], +m[2]]), points]
  );
  assert.ok(ecart < 3, `à moins de 3 m du vrai passage (${ecart.toFixed(1)} m)`);
  await p.close();
  assert.deepEqual(errors, []);
});
