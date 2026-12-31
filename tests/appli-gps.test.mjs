// Dans un vrai navigateur (Chromium ou WebKit, voir tests/aide.mjs) : suivi GPS et SOS.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { browser, openApp, page, preparer, pret, server } from './aide.mjs';

preparer({ avecPage: true });

test('suivi GPS : la trace est écrite par lots, sans perdre de point', async () => {
  const { page: p, errors: errs } = await openApp(browser, server.url);
  const r = await p.evaluate(() => {
    const key = 'tvi3.trk.' + aujourdhui();
    supprimer(key);
    ENREGISTREMENT = true;
    const pts = PISTES[0].s[0];
    // ce qui est enregistré : la trace complète, plus la file des derniers points (voir js/gps/suivi.js)
    const stored = () => {
      const complete = JSON.parse(lireBrut(key) || '[]');
      const file = JSON.parse(lireBrut('tvi3.trkq.' + aujourdhui()) || 'null');
      return file ? Math.min(file.k, complete.length) + file.a.length : complete.length;
    };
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
    supprimer('tvi3.trkq.' + aujourdhui());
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
    btn: $('#trkMap').getAttribute('aria-pressed')
  }));
  assert.equal(s.rec, true, 'enregistrement repris');
  assert.equal(s.btn, 'true');
  // le message suit la demande de garder l'écran allumé, qui prend un instant
  await p.waitForFunction(() => /repris/.test($('#toast')?.textContent || ''), null, { timeout: 5000 });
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
    // trace et guidage repris ensemble au démarrage : deux demandes avant la première réponse
    ENREGISTREMENT = true;
    garderEcranAllume();
    garderEcranAllume();
    await new Promise(r => setTimeout(r, 20));
    pendant.push(actifs);
    ENREGISTREMENT = false;
    liberEcran();
    return { pendant, apres: actifs };
  });
  assert.deepEqual(r, { pendant: [1, 1, 1, 1], apres: 0 });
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
async function avecGps(date, { sansPosition = false } = {}) {
  const r = await openApp(browser, server.url, { date });
  await r.page.evaluate(async sansPos => {
    const i = REMONTEES.findIndex(l => /Boisses/.test(l.n)),
      n = (await reseau()).lift[i][0],
      [longitude, latitude] = deprojeter(RESEAU.X[2 * n], RESEAU.X[2 * n + 1]);
    let recue, erreur;
    Object.defineProperty(navigator.geolocation, 'watchPosition', {
      configurable: true,
      value: (a, b) => ((recue = a), (erreur = b), 1)
    });
    window.capter = (accuracy = 8, dLat = 0) =>
      recue({ coords: { latitude: latitude + dLat, longitude, accuracy }, timestamp: Date.now() });
    window.perdre = (code = 3) => erreur({ code });
    demarrerGps();
    if (!sansPos) capter();
  }, sansPosition);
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
  assert.match(r.pastille, /partir avant 16:02 · /);
  assert.equal(r.alerte, false);
  await p.evaluate(() => perdre());
  await a(p, '15:35');
  r = await verifier();
  assert.match(r.pastille, /27 min · GPS faible, position d'il y a 35 min/);
  assert.equal(r.alerte, true, 'alerte des 30 min');
  await a(p, '15:50');
  r = await verifier();
  assert.match(r.pastille, /12 min · GPS faible, position d'il y a 50 min/);
  assert.equal(r.alerte, true, 'alerte des 15 min');
  await a(p, '16:10');
  assert.doesNotMatch((await verifier()).pastille, /partir avant 16:02/);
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
  const { page: p, errors: errs } = await avecGps('2027-03-22T09:30:00+01:00');
  // prévision de vent reçue à 9 h 30 (réseau simulé), puis plus de réseau ensuite
  const time = [...Array(24).keys()].map(i => `2027-03-22T${String(i).padStart(2, '0')}:00`),
    z = time.map(() => 0),
    g = time.map((_, i) => (i >= 14 ? 85 : 20)),
    h = { time, temperature_2m: z, wind_speed_10m: g, wind_gusts_10m: g, cloud_cover: z, visibility: z };
  Object.assign(h, { freezing_level_height: z, snowfall: z, weather_code: z });
  await p.route(/api\.open-meteo\.com/, r =>
    r.fulfill({
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*' },
      body: JSON.stringify([h, h, h].map(x => ({ hourly: x })))
    })
  );
  await p.evaluate(() => telechargerMeteo(true));
  await p.route(/api\.open-meteo\.com/, r => r.abort());
  await a(p, '12:50');
  const verifier = () =>
    p.evaluate(async () => {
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
  // à midi, une navette toutes les 30 min vers Le Lac : on ne peut pas partir à toute heure
  assert.match(r.pastille, /avant 12:52 si le vent/);
  assert.match(await p.evaluate(() => texteVent()), /85 km\/h.*reçue il y a 3 h/);
  assert.equal(r.alerte, true);
  for (const h of ['13:29', '14:20', '15:05']) {
    await a(p, h);
    r = await verifier();
    assert.match(r.pastille, /💨.*dès que possible.*dernière heure 16:02/, h);
    assert.match(r.classe, /late/, h);
    // texte long : entier, et pas sous les boutons de zoom
    const place = await p.evaluate(() => {
      afficherEcran('vMap');
      const b = $('#retPill'),
        z = $('.zoom').getBoundingClientRect();
      return { entier: b.scrollHeight <= b.clientHeight + 1, libre: b.getBoundingClientRect().right <= z.left };
    });
    assert.deepEqual(place, { entier: true, libre: true });
  }
  await a(p, '15:51');
  assert.equal((await verifier()).alerte, true, 'l’heure normale a ses propres alertes');
  await p.close();
  assert.deepEqual(errs, []);
});

const pastille = p =>
  p.evaluate(async () => {
    await verifierRetour(true);
    return { texte: $('#retPill').textContent, cachee: $('#retPill').hidden };
  });

test('GPS imprécis : ni heure limite, ni trajet, ni recalcul du guidage sur une position à 2 km près', async () => {
  const { page: p, errors: errs } = await avecGps('2027-03-22T14:00:00+01:00');
  await p.evaluate(() => capter(3000, 0.03));
  assert.match((await pastille(p)).texte, /avant 16:02/, 'dernière position précise gardée');
  // guidage : trois positions fantaisistes ne changent pas le trajet
  const r = await p.evaluate(async () => {
    capter();
    const dst = noeudsDuLieu(RESEAU, 'v:lac'),
      R = dijkstra(RESEAU, noeudsDuLieu(RESEAU, 'gps:', true), dst, minutesMaintenant(), 2);
    demarrerGuidage(resumerTrajet(RESEAU, R).steps, { dst });
    const g = GUIDAGE;
    for (let i = 0; i < 4; i++) {
      capter(2500, 0.03);
      await new Promise(r => setTimeout(r, 80));
    }
    const apres = { meme: GUIDAGE === g, sous: $('#gSub').textContent, rouge: $('#guide').classList.contains('off') };
    arreterGuidage();
    $('#rFrom').value = 'gps:';
    $('#rTo').value = 'v:lac';
    await calculerTrajet();
    return { ...apres, trajet: $('#rOut').textContent };
  });
  assert.equal(r.meme, true);
  assert.equal(r.rouge, true);
  assert.match(r.sous, /trop imprécis/);
  assert.match(r.trajet, /trop imprécise/);
  // page neuve, sans aucune position reçue : une seule position imprécise, et l'appli le dit
  await p.close();
  const { page: q, errors: errsQ } = await avecGps('2027-03-22T14:00:00+01:00', { sansPosition: true });
  await q.evaluate(() => capter(3000));
  assert.match((await pastille(q)).texte, /trop imprécis/, 'jamais eu mieux : on le dit');
  await q.close();
  assert.deepEqual(errs, []);
  assert.deepEqual(errsQ, []);
});

test('guidage : GPS perdu signalé avec son âge, puis reprise ; écran gardé allumé jusqu’à l’arrêt', async () => {
  const { page: p, errors: errs } = await avecGps('2027-03-22T14:00:00+01:00');
  await p.evaluate(() => {
    window.verrous = 0;
    Object.defineProperty(navigator, 'wakeLock', {
      configurable: true,
      value: {
        request: async () => {
          verrous++;
          const s = { released: false, release: async () => !s.released && ((s.released = true), verrous--) };
          return s;
        }
      }
    });
    const dst = noeudsDuLieu(RESEAU, 'v:lac'),
      R = dijkstra(RESEAU, noeudsDuLieu(RESEAU, 'gps:', true), dst, minutesMaintenant(), 2);
    demarrerGuidage(resumerTrajet(RESEAU, R).steps, { dst });
  });
  const lire = () =>
    p.evaluate(async () => {
      await new Promise(r => setTimeout(r, 50));
      return { consigne: $('#gTxt').textContent, sous: $('#gSub').textContent, verrous };
    });
  const avant = await lire();
  assert.match(avant.sous, /arrivée vers/);
  assert.equal(avant.verrous, 1);
  await a(p, '14:06');
  await p.evaluate(() => perdre());
  const perdu = await lire();
  assert.equal(perdu.consigne, avant.consigne);
  assert.match(perdu.sous, /GPS perdu depuis 6 min/);
  await p.evaluate(() => capter());
  assert.match((await lire()).sous, /arrivée vers/);
  // GPS muet sans erreur : la position vieillit
  await a(p, '14:12');
  await p.evaluate(() => suivreGuidage());
  assert.match((await lire()).sous, /GPS perdu depuis 6 min/);
  // un enregistrement arrêté pendant le guidage ne rend pas l'écran à sa veille
  await p.evaluate(() => liberEcran());
  assert.equal((await lire()).verrous, 1);
  await p.evaluate(() => arreterGuidage());
  assert.equal((await lire()).verrous, 0);
  await p.close();
  assert.deepEqual(errs, []);
});

test('SOS : position gardée après un rechargement, et donnée même sans le relief', async () => {
  const { page: p, errors: errs } = await avecGps('2027-03-22T14:00:00+01:00');
  await p.reload();
  await pret(p);
  const sms = await p.evaluate(async () => {
    Object.defineProperty(navigator.geolocation, 'watchPosition', { configurable: true, value: () => 1 });
    await afficherSos();
    return decodeURIComponent($('#sosPos a[href^="sms:"]').getAttribute('href'));
  });
  assert.match(sms, /Dernière position connue/);
  await p.close();
  const q = await browser.newPage({ serviceWorkers: 'block', viewport: { width: 390, height: 800 } });
  await q.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
  await q.route('**/relief.png', r => r.abort());
  await q.addInitScript(() => {
    const pos = { coords: { latitude: 45.45, longitude: 6.95, accuracy: 8 }, timestamp: Date.now() };
    Object.defineProperty(navigator.geolocation, 'watchPosition', { configurable: true, value: f => (f(pos), 1) });
  });
  await q.goto(server.url);
  await q.waitForSelector('#loading', { state: 'detached' });
  await q.click('nav button:first-child');
  await q.click('#sosBtn');
  const lien = await q.waitForSelector('#sosPos a[href^="sms:"]', { timeout: 10000 });
  const texte = decodeURIComponent(await lien.getAttribute('href'));
  assert.match(texte, /45\.45000, 6\.95000/);
  assert.doesNotMatch(texte, /altitude/);
  await q.close();
  assert.deepEqual(errs, []);
});

test('retour : sans retour possible la pastille le dit ; pastille orange lisible ; alerte sans cacher SOS', async () => {
  const { page: p, errors: errs } = await avecGps('2027-03-22T15:00:00+01:00');
  const r = await p.evaluate(async () => {
    const lum = c => {
        const [r, g, b] = c
          .match(/[\d.]+/g)
          .slice(0, 3)
          .map(v => ((v /= 255), v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      },
      b = $('#retPill'),
      contrastes = [];
    for (const theme of ['light', 'dark'])
      for (const c of ['', 'warn', 'late']) {
        document.documentElement.dataset.theme = theme;
        b.className = 'retpill ' + c;
        const s = getComputedStyle(b),
          [x, y] = [lum(s.color), lum(s.backgroundColor)].sort((m, n) => n - m);
        contrastes.push((x + 0.05) / (y + 0.05));
      }
    afficherEcran('vMap');
    const libre = [];
    for (const gants of [false, true]) {
      document.body.classList.toggle('gloves', gants);
      alerteRetour(15, 'Retour : partir avant 15:47');
      const s = $('#sosBtn').getBoundingClientRect();
      libre.push($('#sosBtn').contains(document.elementFromPoint(s.x + s.width / 2, s.bottom - 3)));
      $('#retAlert').hidden = true;
    }
    document.body.classList.remove('gloves');
    // niveau bleu, au départ d'une noire sans échappatoire
    REGLAGES.lvl = 1;
    const n = [...Array(RESEAU.N).keys()].find(i => {
      const [x, y] = [RESEAU.X[2 * i], RESEAU.X[2 * i + 1]];
      const src = noeudsDepart(RESEAU, x, y);
      return (
        !src.some(k => noeudsRetour(RESEAU, 1)[k]) &&
        Math.min(...src.map(k => niveauRetour(RESEAU, k))) === 3 &&
        x > CARTE_X &&
        y > CARTE_Y
      );
    });
    changerMA_POSITION({ x: RESEAU.X[2 * n], y: RESEAU.X[2 * n + 1], acc: 8, t: Date.now() });
    await verifierRetour(true);
    return { contrastes, libre, texte: b.textContent, cachee: b.hidden };
  });
  assert.ok(
    r.contrastes.every(c => c >= 4.5),
    r.contrastes.map(c => c.toFixed(1)).join(' ')
  );
  assert.deepEqual(r.libre, [true, true]);
  assert.equal(r.cachee, false);
  assert.match(r.texte, /Pas de retour à votre niveau : il faut passer par une noire/);
  await p.close();
  assert.deepEqual(errs, []);
});

test('SOS hors du domaine : position seule, sans piste, remontée ni altitude fausses', async () => {
  const { page: p, errors: errs } = await openApp(browser, server.url);
  const r = await p.evaluate(async () => {
    await altitudes(); // sinon l'écran SOS l'attend, et le GPS refusé efface entre-temps la position posée ici
    const lire = async (lon, lat) => {
      const [x, y] = projeter(lon, lat);
      changerMA_POSITION({ x, y, acc: 8, t: Date.now() });
      await afficherSos();
      const sms = decodeURIComponent($('#sosPos a[href^="sms:"]').getAttribute('href'));
      return { sms, texte: $('#sosPos').textContent };
    };
    return { lyon: await lire(4.8357, 45.764), tignes: await lire(6.906, 45.468) };
  });
  assert.match(r.lyon.sms, /URGENCE\. Position : 45\.76400, 4\.83570/);
  assert.doesNotMatch(r.lyon.sms, /altitude|remontée|piste|Domaine/);
  assert.match(r.lyon.texte, /hors du domaine/);
  assert.match(r.tignes.sms, /URGENCE ski.*altitude ≈ \d{4} m.*remontée.*Domaine Tignes/);
  // « Tout effacer » efface aussi la position gardée pour le SOS
  const garde = await p.evaluate(() => {
    window.dispatchEvent(new Event('pagehide'));
    const avant = !!sessionStorage.getItem('tvi3.pos');
    oublierPosition();
    window.dispatchEvent(new Event('pagehide'));
    return [avant, !!sessionStorage.getItem('tvi3.pos')];
  });
  assert.deepEqual(garde, [true, false]);
  assert.equal(
    await p.evaluate(() => $('#train-versVal').textContent),
    '8:15, 8:45, 11:00, 14:30, 16:35, 17:35, 18:30'
  );
  await p.close();
  assert.deepEqual(errs, []);
});

test('trace GPS : la file des derniers points se fusionne avec la trace complète, sans doublon', async () => {
  const { page: p, errors: errs } = await openApp(browser, server.url);
  const r = await p.evaluate(async () => {
    const d = aujourdhui();
    const pt = i => {
      const [lo, la] = deprojeter(1000 + i * 20, 500000 + i * 20);
      return { timestamp: Date.now() + i * 60000, coords: { latitude: la, longitude: lo, accuracy: 5 } };
    };
    supprimer('tvi3.trk.' + d);
    supprimer('tvi3.trkq.' + d);
    oublierTrace();
    ENREGISTREMENT = true;
    ajouterPoint(pt(0)); // premier point : trace complète écrite tout de suite
    await new Promise(r => setTimeout(r, 200)); // écriture confirmée
    ajouterPoint(pt(1));
    ajouterPoint(pt(2));
    ecrireFileTrace(); // les derniers points vont dans la file (petite, écrite à part)
    const apresFile = {
      complete: JSON.parse(lireBrut('tvi3.trk.' + d)).length,
      file: JSON.parse(lireBrut('tvi3.trkq.' + d)).a.length,
      fusion: lireTraceStockee(d).length
    };
    ecrireTrace(); // consolidation : la trace complète reprend tout, la file disparaît une fois l'écriture confirmée
    await new Promise(r => setTimeout(r, 200));
    const apresConsolidation = {
      complete: JSON.parse(lireBrut('tvi3.trk.' + d)).length,
      file: lireBrut('tvi3.trkq.' + d),
      fusion: lireTraceStockee(d).length
    };
    ENREGISTREMENT = false;
    supprimerTrace(d);
    return { apresFile, apresConsolidation };
  });
  await p.close();
  assert.deepEqual(r.apresFile, { complete: 1, file: 2, fusion: 3 });
  assert.deepEqual(r.apresConsolidation, { complete: 3, file: null, fusion: 3 });
  assert.deepEqual(errs, []);
});

test('suivi GPS : la carte ne se recentre pas à chaque position, seulement quand le point sort du centre', async () => {
  const { page: p, errors: errs } = await openApp(browser, server.url);
  const r = await p.evaluate(() => {
    centrerSur(5000, 5000, 5);
    const avant = decalX;
    suivreSurCarte(5002, 5002); // petit déplacement : rien ne bouge
    const petit = decalX === avant;
    suivreSurCarte(5000 + 100000, 5000); // sort de l'écran : la carte suit
    const grand = decalX !== avant;
    return { petit, grand };
  });
  await p.close();
  assert.deepEqual(r, { petit: true, grand: true });
  assert.deepEqual(errs, []);
});

test('SOS : un numéro de secours des pistes par station', async () => {
  const numeros = await page.$$eval('#vSos a.sosbig', l => l.map(x => x.getAttribute('href')));
  assert.deepEqual(numeros, ['tel:112', 'tel:+33479060210', 'tel:+33479063200']);
});

test('SOS : haute précision redemandée après un arrêt prolongé, et gardée tant que l’écran est ouvert', async () => {
  const { page: p, errors: errs } = await openApp(browser, server.url);
  const essai = eco =>
    p.evaluate(async eco => {
      const demandes = [];
      let recue;
      Object.defineProperty(navigator.geolocation, 'watchPosition', {
        configurable: true,
        value: (ok, ko, o) => ((recue = ok), demandes.push(o.enableHighAccuracy), demandes.length)
      });
      const capter = () => recue({ coords: { latitude: 45.45, longitude: 6.95, accuracy: 8 }, timestamp: Date.now() });
      const vraie = Date.now,
        attendre = minutes => {
          const t = Date.now() + minutes * 60000;
          Date.now = () => t;
        };
      afficherEcran('vMap');
      arreterGps();
      REGLAGES.eco = eco;
      demarrerGps();
      capter();
      attendre(3);
      capter();
      const immobile = demandes.at(-1);
      afficherEcran('vSos');
      await afficherSos();
      const sos = demandes.at(-1);
      attendre(3);
      capter();
      const ensuite = demandes.at(-1);
      afficherEcran('vMap');
      const quitte = demandes.at(-1);
      Date.now = vraie;
      return { immobile, sos, ensuite, quitte };
    }, eco);
  const normal = await essai(false);
  assert.deepEqual([normal.immobile, normal.sos, normal.ensuite], [false, true, true]);
  const eco = await essai(true);
  assert.deepEqual(eco, { immobile: false, sos: true, ensuite: true, quitte: false });
  await p.close();
  assert.deepEqual(errs, []);
});

test('GPS allégé : précision reprise après 15 m, pas pour un saut dans la marge d’erreur', async () => {
  const { page: p, errors: errs } = await openApp(browser, server.url);
  const r = await p.evaluate(() => {
    const demandes = [];
    let recue;
    Object.defineProperty(navigator.geolocation, 'watchPosition', {
      configurable: true,
      value: (ok, ko, o) => ((recue = ok), demandes.push(o.enableHighAccuracy), demandes.length)
    });
    // 0,001° de latitude = 111 m
    const capter = (metres, accuracy) =>
      recue({ coords: { latitude: 45.45 + metres / 111140, longitude: 6.95, accuracy }, timestamp: Date.now() });
    const vraie = Date.now,
      t = vraie() + 3 * 60000;
    demarrerGps();
    capter(0, 8);
    Date.now = () => t;
    capter(5, 8);
    const immobile = demandes.at(-1);
    capter(60, 100);
    const saut = demandes.at(-1);
    capter(40, 8);
    const bouge = demandes.at(-1);
    Date.now = vraie;
    arreterGps();
    return { immobile, saut, bouge };
  });
  assert.deepEqual(r, { immobile: false, saut: false, bouge: true });
  await p.close();
  assert.deepEqual(errs, []);
});

test('carte : un message ne recouvre ni le bouton SOS ni les boutons ronds', async () => {
  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [667, 375],
    [1280, 800]
  ]) {
    const { page: p, errors: errs } = await openApp(browser, server.url, { viewport: { width, height } });
    const couverts = await p.evaluate(() => {
      afficherEcran('vMap');
      const bad = [];
      for (const gants of [false, true]) {
        document.body.classList.toggle('gloves', gants);
        avertir("La carte hors ligne n'a pas pu s'installer : l'appli marche, mais avec du réseau", true);
        bandeauAnnuler('Signalée fermée. Trajets recalculés.', () => {});
        for (const id of ['#toast', '#ouvUndo']) {
          const m = document.querySelector(id).getBoundingClientRect();
          for (const cible of ['#sosBtn', '.zoom']) {
            const c = document.querySelector(cible).getBoundingClientRect();
            if (m.left < c.right && c.left < m.right && m.top < c.bottom && c.top < m.bottom)
              bad.push(`${gants ? 'gants ' : ''}${id} sur ${cible}`);
          }
        }
      }
      return bad;
    });
    assert.deepEqual(couverts, [], `${width}x${height}`);
    await p.close();
    assert.deepEqual(errs, []);
  }
});

test('batterie : une position reçue déplace le point sans toucher au reste de la carte', async () => {
  const { page: p, errors: errs } = await avecGps('2027-03-22T15:20:00+01:00');
  const r = await p.evaluate(async () => {
    const taille = $('#gMe .ic').getAttribute('transform'),
      avant = $('#gMe .ptr').getAttribute('transform'),
      vus = [];
    const o = new MutationObserver(l => vus.push(...l));
    o.observe($('#vp'), { subtree: true, childList: true, attributes: true });
    capter(8, 0.0002);
    vus.push(...o.takeRecords());
    o.disconnect();
    const ailleurs = vus.filter(m => !m.target.closest('#gMe')).length,
      recrees = vus.filter(m => m.type === 'childList').length;
    const deplace = $('#gMe .ptr').getAttribute('transform') !== avant;
    // la taille suit toujours le zoom
    centrerSur(MA_POSITION.x, MA_POSITION.y, 9);
    await new Promise(f => setTimeout(f, 300));
    const zoome = $('#gMe .ic').getAttribute('transform') !== taille;
    // signal perdu puis revenu : le point disparaît, puis revient à la bonne taille
    perdre();
    const vide = $('#gMe').childElementCount;
    capter();
    return {
      deplace,
      zoome,
      vide,
      ailleurs,
      recrees,
      revenu: $('#gMe .ic').getAttribute('transform') === $('#gPoi .ic').getAttribute('transform')
    };
  });
  await p.close();
  assert.deepEqual(r, { deplace: true, zoome: true, vide: 0, ailleurs: 0, recrees: 0, revenu: true });
  assert.deepEqual(errs, []);
});

test('batterie : la trace en cours s’allonge par morceaux, sans trou ni redessin des morceaux finis', async () => {
  const { page: p, errors: errs } = await avecGps('2027-03-22T15:20:00+01:00');
  const r = await p.evaluate(async () => {
    const jour = aujourdhui(),
      points = n => Array.from({ length: n }, (_, i) => [30000 + i, 5000 + i, 5000 + (i % 7), 6]),
      attendre = () => new Promise(f => setTimeout(f, 100)),
      // tous les points dessinés, sans la répétition entre deux morceaux
      dessines = () =>
        [...$('#gTrk').children].flatMap((c, i) =>
          c
            .getAttribute('d')
            .slice(1)
            .split('L')
            .slice(i ? 1 : 0)
        );
    const poser = async n => {
      oublierTrace(jour);
      localStorage.setItem('tvi3.trkq.' + jour, JSON.stringify({ k: 0, a: points(n) }));
      signaler('trace-en-cours');
      await attendre();
      return (
        dessines().join() ===
        points(n)
          .map(q => q[1] + ' ' + q[2])
          .join()
      );
    };
    changerENREGISTREMENT(true);
    const exacts = [await poser(1), await poser(199), await poser(200), await poser(201), await poser(202)],
      premier = $('#gTrk').firstElementChild;
    let changes = 0;
    new MutationObserver(l => (changes += l.length)).observe(premier, { attributes: true });
    exacts.push(await poser(650));
    const garde = premier === $('#gTrk').firstElementChild && changes === 0,
      morceaux = $('#gTrk').childElementCount;
    // trace effacée puis remise : redessinée entière
    $('#gTrk').innerHTML = '';
    exacts.push(await poser(655));
    changerENREGISTREMENT(false);
    return { exacts, garde, morceaux };
  });
  await p.close();
  assert.deepEqual(r, { exacts: Array(7).fill(true), garde: true, morceaux: 4 });
  assert.deepEqual(errs, []);
});

test('batterie : le son de l’alerte s’éteint après un appui, et se rallume sans geste pour l’alerte', async () => {
  const { page: p, errors: errs } = await openApp(browser, server.url);
  await p.evaluate(() => {
    window.son = { etat: 'aucun', bips: 0 };
    const noeud = () => ({
      connect: n => n,
      start: () => son.etat === 'running' && son.bips++,
      stop() {},
      frequency: {},
      gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }
    });
    window.AudioContext = class {
      constructor() {
        son.etat = 'running';
      }
      get state() {
        return son.etat;
      }
      currentTime = 0;
      createOscillator = noeud;
      createGain = noeud;
      async suspend() {
        son.etat = 'suspended';
      }
      async resume() {
        son.etat = 'running';
      }
    };
  });
  await p.mouse.click(200, 400);
  assert.equal(await p.evaluate(() => son.etat), 'running');
  await p.waitForFunction(() => son.etat === 'suspended');
  await p.evaluate(() => alerteRetour(15, 'Retour : partir avant 15:47'));
  await p.waitForFunction(() => son.bips === 3);
  await p.waitForFunction(() => son.etat === 'suspended');
  await p.close();
  assert.deepEqual(errs, []);
});
