// Dans un vrai navigateur (Chromium ou WebKit, voir tests/aide.mjs) : suivi GPS et SOS.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { lancerNavigateur, openApp, pret, serve } from './aide.mjs';

let server, browser, page, errors;
before(async () => {
  server = await serve();
  browser = await lancerNavigateur();
  ({ page, errors } = await openApp(browser, server.url));
});
after(async () => {
  await browser?.close();
  server?.close();
});

test('suivi GPS : la trace est écrite par lots, sans perdre de point', async () => {
  const { page: p, errors: errs } = await openApp(browser, server.url);
  const r = await p.evaluate(() => {
    const key = 'tvi3.trk.' + aujourdhui();
    supprimer(key);
    ENREGISTREMENT = true;
    const pts = PISTES[0].s[0];
    const stored = () => JSON.parse(lireBrut(key) || '[]').length;
    const seen = [];
    let n = 0;
    for (let i = 0; i + 1 < pts.length && n < 8; i += 2, n++) {
      const [lo, la] = deprojeter(pts[i] + n * 5, pts[i + 1] + n * 5);
      ajouterPoint({ timestamp: Date.now(), coords: { latitude: la, longitude: lo, accuracy: 5 } });
      seen.push(stored());
    }
    const [unknownLo, unknownLa] = deprojeter(pts[0], pts[1]);
    ajouterPoint({ timestamp: Date.now(), coords: { latitude: unknownLa, longitude: unknownLo, accuracy: null } });
    n++;
    const shown = lireTrace(aujourdhui()).length;
    window.dispatchEvent(new Event('pagehide')); // l'appli passe en arrière-plan ou se ferme
    const after = stored();
    ENREGISTREMENT = false;
    oublierTrace();
    supprimer(key);
    return { seen, shown, after, n };
  });
  await p.close();
  assert.equal(r.seen[0], 1, 'premier point écrit tout de suite');
  assert.ok(
    r.seen.slice(1).every(v => v === 1),
    'les points suivants attendent le prochain lot'
  );
  assert.equal(r.shown, r.n, 'mais ils sont déjà affichés');
  assert.equal(r.after, r.n, 'tout est écrit quand l’appli passe en arrière-plan');
  assert.deepEqual(errs, []);
});

test('suivi GPS : l’enregistrement reprend tout seul si Safari recharge l’appli', async () => {
  const { page: p, errors: errs } = await openApp(browser, server.url);
  await p.context().grantPermissions(['geolocation']);
  await p.context().setGeolocation({ latitude: 45.45, longitude: 6.95 });
  const reload = async () => {
    await p.reload();
    await pret(p);
  };
  // enregistrement démarré, puis page rechargée (arrière-plan, manque de mémoire, mise à jour…)
  await p.evaluate(() => demarrerEnregistrement());
  await reload();
  let s = await p.evaluate(() => ({
    rec: ENREGISTREMENT,
    btn: $('#trkB').textContent,
    toast: $('#toast')?.textContent
  }));
  assert.equal(s.rec, true, 'enregistrement repris');
  assert.equal(s.btn, 'Arrêter');
  assert.match(s.toast, /repris/);
  // arrêté volontairement : pas de reprise
  await p.evaluate(() => arreterEnregistrement());
  await reload();
  assert.equal(await p.evaluate(() => ENREGISTREMENT), false);
  // enregistrement oublié la veille : on ne le reprend pas aujourd'hui
  await p.evaluate(() => localStorage.setItem('tvi3.rec', JSON.stringify('2027-03-21')));
  await reload();
  s = await p.evaluate(() => ({ rec: ENREGISTREMENT, flag: localStorage.getItem('tvi3.rec') }));
  assert.equal(s.rec, false);
  assert.equal(s.flag, '""');
  assert.equal(await p.evaluate(() => clesSauvegarde().includes('tvi3.rec')), false, 'pas dans les sauvegardes');
  await p.close();
  assert.deepEqual(errs, []);
});

test('GPS : écran allumé pendant l’enregistrement, rendu à « Arrêter », même après plusieurs essais', async () => {
  const { page: p } = await openApp(browser, server.url);
  const r = await p.evaluate(async () => {
    // faux verrou d'écran : compte les verrous encore actifs
    let actifs = 0;
    Object.defineProperty(navigator, 'wakeLock', {
      configurable: true,
      value: {
        request: async () => {
          actifs++;
          const s = { released: false, release: async () => !s.released && ((s.released = true), actifs--) };
          return s;
        }
      }
    });
    const retour = () => document.dispatchEvent(new Event('visibilitychange')); // retour au premier plan
    const pendant = [];
    for (let i = 0; i < 3; i++) {
      ENREGISTREMENT = true;
      await garderEcranAllume();
      retour();
      retour();
      await new Promise(r => setTimeout(r, 20));
      pendant.push(actifs);
      ENREGISTREMENT = false;
      liberEcran();
    }
    return { pendant, apres: actifs };
  });
  assert.deepEqual(r, { pendant: [1, 1, 1], apres: 0 });
  await p.close();
});

test('SOS : position et piste proche affichées ; une position ancienne est signalée, SMS compris', async () => {
  const r = await page.evaluate(async () => {
    const p = PISTES.find(x => x.n && x.c === 'r'),
      [x, y] = [p.s[0][0], p.s[0][1]],
      lire = async t => {
        MA_POSITION = { x, y, acc: 8, t };
        await afficherSos();
        const o = $('#sosPos');
        return {
          piste: o.textContent.includes(p.n),
          alerte: !!o.querySelector('.warn'),
          sms: decodeURIComponent(o.querySelector('a[href^="sms:"]').getAttribute('href'))
        };
      };
    const frais = await lire(Date.now() - 20000),
      ancien = await lire(Date.now() - 5 * 60000);
    MA_POSITION = null;
    dessinerPosition();
    return { frais, ancien };
  });
  assert.equal(r.frais.piste, true);
  assert.equal(r.frais.alerte, false);
  assert.match(r.frais.sms, /URGENCE ski\. Position : 45\.\d{5}, [67]\.\d{5}/);
  assert.equal(r.ancien.alerte, true);
  assert.match(r.ancien.sms, /Position relevée il y a 5 min/);
});

// Vraie suite d'événements : GPS simulé qui donne une position au bas des Boisses, puis ne répond plus
async function avecGps(date) {
  const r = await openApp(browser, server.url, { date });
  await r.page.evaluate(async () => {
    const i = REMONTEES.findIndex(l => /Boisses/.test(l.n)),
      n = (await reseau()).lift[i][0],
      [longitude, latitude] = deprojeter(RESEAU.X[2 * n], RESEAU.X[2 * n + 1]);
    let recue, erreur;
    Object.defineProperty(navigator.geolocation, 'watchPosition', {
      configurable: true,
      value: (a, b) => ((recue = a), (erreur = b), 1)
    });
    window.capter = () => recue({ coords: { latitude, longitude, accuracy: 8 }, timestamp: Date.now() });
    window.perdre = (code = 3) => erreur({ code });
    demarrerGps();
    capter();
  });
  return r;
}
const a = (p, heure) => p.clock.setFixedTime(new Date(`2027-03-22T${heure}:00+01:00`));

test('SOS : GPS perdu, la dernière position connue reste, datée, jusqu’au retour du signal', async () => {
  const { page: p, errors: errs } = await avecGps('2027-03-22T15:20:00+01:00');
  const lire = () =>
    p.evaluate(async () => {
      await new Promise(r => setTimeout(r, 200));
      const lien = $('#sosPos a[href^="sms:"]');
      return { texte: $('#sosPos').textContent, sms: lien && decodeURIComponent(lien.getAttribute('href')) };
    });
  await p.evaluate(() => afficherEcran('vSos'));
  assert.match((await lire()).sms, /ski\. Position : 45/);
  await a(p, '15:32');
  await p.evaluate(() => perdre()); // l'écran ouvert se met à jour tout seul
  let r = await lire();
  assert.match(r.texte, /Dernière position connue, relevée il y a 12 min/);
  assert.match(r.sms, /Dernière position connue, relevée il y a 12 min : 45\.\d{5}/);
  await p.evaluate(() => capter());
  r = await lire();
  assert.doesNotMatch(r.texte, /Dernière position/);
  // autorisation retirée : la dernière position reste utile
  await p.evaluate(() => perdre(1));
  await p.evaluate(() => afficherSos());
  assert.match((await lire()).sms, /Dernière position connue/);
  await p.close();
  assert.deepEqual(errs, []);
});

test('retour : GPS perdu, la pastille et les alertes continuent depuis la dernière position', async () => {
  const { page: p, errors: errs } = await avecGps('2027-03-22T15:00:00+01:00');
  const verifier = () =>
    p.evaluate(async () => {
      await verifierRetour(true);
      const r = { pastille: $('#retPill').textContent, cachee: $('#retPill').hidden, alerte: !$('#retAlert').hidden };
      $('#retAlert').hidden = true;
      return r;
    });
  let r = await verifier();
  assert.match(r.pastille, /partir avant 15:47 · 47 min$/);
  assert.equal(r.alerte, false);
  await p.evaluate(() => perdre());
  await a(p, '15:20');
  r = await verifier();
  assert.match(r.pastille, /27 min · GPS perdu, position d'il y a 20 min/);
  assert.equal(r.alerte, true, 'alerte des 30 min');
  await a(p, '15:35');
  r = await verifier();
  assert.match(r.pastille, /12 min · GPS perdu, position d'il y a 35 min/);
  assert.equal(r.alerte, true, 'alerte des 15 min');
  await a(p, '15:58');
  assert.doesNotMatch((await verifier()).pastille, /partir avant 15:47/);
  // « Voir le trajet » part de la dernière position au lieu d'attendre le GPS
  await p.evaluate(() => $('#retPill').click());
  assert.match(await p.evaluate(() => $('#rFrom').value), /^xy:/);
  // GPS arrêté exprès : plus de pastille
  await p.evaluate(() => arreterGps());
  assert.equal((await verifier()).cachee, true);
  await p.close();
  assert.deepEqual(errs, []);
});

test('retour : vent fort, l’alerte reste rouge après l’heure prudente et l’heure normale alerte encore', async () => {
  const { page: p, errors: errs } = await avecGps('2027-03-22T12:50:00+01:00');
  const verifier = () =>
    p.evaluate(async () => {
      const time = [...Array(24).keys()].map(i => `2027-03-22T${String(i).padStart(2, '0')}:00`),
        z = time.map(() => 0),
        g = time.map((_, i) => (i >= 14 ? 85 : 20)),
        h = { time, temperature_2m: z, wind_speed_10m: g, wind_gusts_10m: g, cloud_cover: z, visibility: z };
      Object.assign(h, { freezing_level_height: z, snowfall: z, weather_code: z });
      changerMETEO({ t: Date.now(), d: [h, h, h] });
      capter();
      await verifierRetour(true);
      const r = {
        pastille: $('#retPill').textContent,
        classe: $('#retPill').className,
        alerte: !$('#retAlert').hidden
      };
      $('#retAlert').hidden = true;
      return r;
    });
  let r = await verifier();
  assert.match(r.pastille, /avant 13:02 si le vent/);
  assert.equal(r.alerte, true);
  for (const h of ['13:29', '14:20', '15:05']) {
    await a(p, h);
    r = await verifier();
    assert.match(r.pastille, /💨.*dès que possible.*dernière heure 15:47/, h);
    assert.match(r.classe, /late/, h);
    // texte long : entier, et pas sous les boutons de zoom
    const place = await p.evaluate(() => {
      afficherEcran('vMap');
      const b = $('#retPill'),
        z = $('#zout').getBoundingClientRect();
      return { entier: b.scrollHeight <= b.clientHeight + 1, libre: b.getBoundingClientRect().right <= z.left };
    });
    assert.deepEqual(place, { entier: true, libre: true });
  }
  await a(p, '15:20');
  assert.equal((await verifier()).alerte, true, 'l’heure normale a ses propres alertes');
  await p.close();
  assert.deepEqual(errs, []);
});
