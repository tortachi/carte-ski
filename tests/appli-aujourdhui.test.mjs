// Dans un vrai navigateur (Chromium ou WebKit, voir tests/aide.mjs) : Aujourd’hui et Séjour, météo, rendez-vous, mode essai.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { lancerNavigateur, openApp, pret, serve } from './aide.mjs';

let server, browser, page;
before(async () => {
  server = await serve();
  browser = await lancerNavigateur();
  ({ page } = await openApp(browser, server.url));
});
after(async () => {
  await browser?.close();
  server?.close();
});

test('rendez-vous reçu par lien : on demande avant de remplacer celui qu’on a déjà', async () => {
  const { page: p, errors: errs } = await openApp(browser, server.url);
  const ll = await p.evaluate(() => {
    const [x, y] = centreDe(parId[REMONTEES[0].id]);
    const [lo, la] = deprojeter(x, y);
    localStorage.setItem(
      'tvi3.rdv',
      JSON.stringify({ id: 'mien', n: 'Mon rendez-vous', x, y, t: '15:00', d: '2027-03-23' })
    );
    return la.toFixed(5) + ',' + lo.toFixed(5);
  });
  const link = `${server.url}?pt=${ll}&n=Autre%20lieu&rdv=12:30&d=2027-03-22`;
  const openLink = async () => {
    await p.goto(link);
    await pret(p);
    await p.waitForTimeout(100);
  };
  const state = () =>
    p.evaluate(() => ({
      asked: document.getElementById('dlgRdvIn').classList.contains('on'),
      text: document.getElementById('rdvInTxt').textContent,
      stored: JSON.parse(localStorage.getItem('tvi3.rdv')).n
    }));
  await openLink();
  let s = await state();
  assert.ok(s.asked, 'la question est posée');
  assert.match(s.text, /Mon rendez-vous/);
  assert.match(s.text, /Autre lieu/);
  assert.equal(s.stored, 'Mon rendez-vous', 'rien n’est écrasé avant la réponse');
  await p.click('#rdvInNo');
  assert.equal((await state()).stored, 'Mon rendez-vous');
  await openLink();
  await p.click('#rdvInYes');
  s = await state();
  assert.equal(s.stored, 'Autre lieu');
  assert.equal(s.asked, false);
  // le même lien une deuxième fois : c'est déjà notre rendez-vous, pas de question
  await openLink();
  assert.equal((await state()).asked, false);
  await p.close();
  assert.deepEqual(errs, []);
});

test('météo : une seule requête Open-Meteo pour les trois altitudes, libellés des codes WMO', async () => {
  const { page: p, errors: errs } = await openApp(browser, server.url);
  const urls = [];
  await p.route(/api\.open-meteo\.com/, r => {
    urls.push(r.request().url());
    const h = { time: ['2027-03-22T10:00'] };
    for (const k of [
      'temperature_2m',
      'wind_speed_10m',
      'wind_gusts_10m',
      'cloud_cover',
      'visibility',
      'freezing_level_height',
      'snowfall',
      'weather_code'
    ])
      h[k] = [1];
    r.fulfill({
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*' },
      body: JSON.stringify([1, 2, 3].map(() => ({ hourly: h })))
    });
  });
  const r = await p.evaluate(async () => {
    await telechargerMeteo(true);
    return { n: METEO && METEO.d.length, codes: [null, 0, 1, 2, 3, 45, 51, 61, 71, 80, 85, 95].map(libelleTemps) };
  });
  await p.close();
  assert.equal(urls.length, 1);
  assert.match(urls[0], /latitude=[\d.]+,[\d.]+,[\d.]+&longitude=[\d.]+,[\d.]+,[\d.]+&elevation=1850,2827,3456/);
  assert.equal(r.n, 3);
  assert.deepEqual(r.codes, [
    '',
    'Grand soleil',
    'Peu nuageux',
    'Nuageux',
    'Couvert',
    'Brouillard',
    'Bruine',
    'Pluie',
    'Neige',
    'Averses',
    'Averses de neige',
    'Orage'
  ]);
  assert.deepEqual(errs, []);
});

test('image du séjour : un échec est signalé au lieu de partager un fichier vide', async () => {
  const { page: p } = await openApp(browser, server.url);
  const r = await p.evaluate(async () => {
    // une journée de ski à résumer
    faites.add(PISTES[0].id);
    FAITES_LE[PISTES[0].id] = aujourdhui();
    HTMLCanvasElement.prototype.toBlob = cb => cb(null);
    let shared = false;
    navigator.share = async () => (shared = true);
    navigator.canShare = () => true;
    await partagerResume();
    return { shared, toast: $('#toast').textContent };
  });
  await p.close();
  assert.equal(r.shared, false);
  assert.match(r.toast, /n'a pas pu être créée/);
});

test('Aujourd’hui : chaque carte une seule fois, sans erreur affichée d’office', async () => {
  const r = await page.evaluate(() => {
    afficherEcran('vToday');
    const n = q => document.querySelectorAll(q).length;
    return {
      aller: n('#tdItin'),
      // « Aller à… » est ouvert d'office pendant le séjour seulement (un test précédent a changé les dates)
      ouvert: $('#tdItin').open === (aujourdhui() >= SEJOUR.from && aujourdhui() <= SEJOUR.to),
      wx: n('#tdWx'),
      actualiser: n('#wxR'),
      depart: $('#tdFrom') ? $('#tdFrom').value : 'absent',
      maison: n('[data-tact=homego]'),
      erreur: /impossible|aucun trajet/i.test($('#tdOut').textContent)
    };
  });
  assert.deepEqual(r, {
    aller: 1,
    ouvert: true,
    maison: 1,
    wx: 1,
    actualiser: 1,
    depart: 'absent',
    erreur: false
  });
});

test('Aujourd’hui : « Créer le trajet retour » remplit « Aller à… » depuis la dernière position', async () => {
  const r = await page.evaluate(() => {
    afficherEcran('vToday');
    const [x, y] = centreDe(parId[REMONTEES[0].id]);
    changerMA_POSITION({ x, y, acc: 8, t: Date.now() });
    afficherAujourdhui();
    $('[data-tact=homego]').click();
    return { de: $('#rFrom').value, a: $('#rTo').value, ouvert: $('#tdItin').open };
  });
  assert.deepEqual(r, { de: 'gps:', a: 'home:', ouvert: true });
  await page.waitForFunction(() => !/Calcul…/.test($('#rOut').textContent));
  assert.match(await page.evaluate(() => $('#rOut').textContent), /arrivée/);
});

test('Aujourd’hui : cartes repliables, défilement sans décaler l’écran', async () => {
  const r = await page.evaluate(async () => {
    afficherEcran('vToday');
    ouvrirItineraire();
    await new Promise(r => requestAnimationFrame(() => setTimeout(r, 50)));
    return {
      repliables: ['#tdItin', '#tdWx'].map(q => $(q) && $(q).tagName),
      main: document.querySelector('main').scrollTop
    };
  });
  assert.deepEqual(r, { repliables: ['DETAILS', 'DETAILS'], main: 0 });
});

test('Séjour : une seule rangée de chiffres, suivi GPS masqué hors enregistrement', async () => {
  // une piste faite : sinon Séjour affiche la phrase du nouvel utilisateur, pas les chiffres
  await page.evaluate(() => {
    faites.add(PISTES[0].id);
    afficherEcran('vMe');
  });
  await page.waitForSelector('#stats .stat');
  const r = await page.evaluate(() => {
    return {
      tuiles: document.querySelectorAll('#stats .stat').length
    };
  });
  assert.deepEqual(r, { tuiles: 4 });
});

test('Prêt à partir : dès maintenant l’essentiel, tout la dernière semaine, rien pendant le séjour', async () => {
  const vu = async date => {
    const { page: p, errors: errs } = await openApp(browser, server.url, { date });
    const r = await p.evaluate(() => {
      afficherEcran('vToday');
      return {
        liste: !!$('#tdReady'),
        ouverte: !!$('#tdReady') && $('#tdReady').open !== false,
        lignes: [...document.querySelectorAll('#tdReady .rdy')].map(li => li.id || 'info'),
        install: /Installer la carte/.test($('#tdTop').textContent)
      };
    });
    assert.deepEqual(errs, []);
    await p.close();
    return r;
  };
  // J-5 : la ligne remplace la carte « Installer »
  assert.deepEqual(await vu('2027-03-10T19:00:00+01:00'), {
    liste: true,
    ouverte: true,
    lignes: ['rdyInst', 'rdyOff', 'rdyGps', 'rdyWx', 'rdyBk', 'info'],
    install: false
  });
  // des semaines avant : météo et sauvegarde n'auraient pas de sens
  assert.deepEqual(await vu('2026-12-28T19:00:00+01:00'), {
    liste: true,
    ouverte: true,
    lignes: ['rdyInst', 'rdyOff', 'rdyGps'],
    install: false
  });
  assert.equal((await vu('2027-03-22T10:30:00+01:00')).liste, false); // pendant le séjour
});

test('sans dates choisies : l’appli les demande, puis s’en sert', async () => {
  const { page: p, errors: errs } = await openApp(browser, server.url, { sejour: null });
  const r = await p.evaluate(() => {
    afficherEcran('vToday');
    return {
      bouton: !!$('#tdDates'),
      pret: [...document.querySelectorAll('#tdReady .rdy')].map(li => li.id),
      retour: $('#tdItin').open,
      compte: /J-|Jour \d/.test($('#tdTop').textContent)
    };
  });
  assert.deepEqual(r, { bouton: true, pret: ['rdyInst', 'rdyOff', 'rdyGps'], retour: true, compte: false });
  await p.click('#tdDates');
  await p.waitForFunction(() => $('#sReg > details').open && $('#vMe').classList.contains('on'));
  assert.equal(await p.evaluate(() => !!$('#planOut .vide')), true, 'planning : dates demandées');
  // une seule date saisie : elle reste en place, sans erreur, en attendant l'autre
  await p.fill('#sFrom', '2027-03-21');
  await p.locator('#sFrom').dispatchEvent('change');
  assert.deepEqual(await p.evaluate(() => [$('#sFrom').value, SEJOUR.aSaisir]), ['2027-03-21', true]);
  await p.fill('#sTo', '2027-03-24');
  await p.locator('#sTo').dispatchEvent('change');
  const s = await p.evaluate(() => {
    afficherEcran('vToday');
    return [
      SEJOUR.aSaisir,
      $('#tdTop').textContent,
      !!$('#tdDates'),
      document.querySelectorAll('#planOut .plan').length
    ];
  });
  assert.deepEqual([s[0], s[2], s[3]], [false, false, 4]);
  assert.match(s[1], /Jour 2 sur 4/);
  assert.deepEqual(errs, []);
  await p.close();
});

test('Prêt à partir : des semaines avant, la carte se replie et reste comme on la laisse', async () => {
  const { page: p, errors: errs } = await openApp(browser, server.url, { date: '2026-12-28T19:00:00+01:00' });
  const r = await p.evaluate(async () => {
    localStorage.setItem('tvi3.instOk', 'true');
    localStorage.setItem('tvi3.gpsOk', '1');
    afficherEcran('vToday');
    const etat = () => ({ ouverte: $('#tdReady').open, texte: $('#rdyN').textContent });
    await new Promise(ok => setTimeout(ok, 500));
    const avant = etat();
    $('#tdReady').open = false;
    afficherAujourdhui();
    await new Promise(ok => setTimeout(ok, 500));
    return { avant, apres: etat() };
  });
  assert.match(r.avant.texte, /^\d sur 3 prêts\.$|^Tout est prêt\.$/);
  assert.equal(r.avant.ouverte, r.avant.texte !== 'Tout est prêt.');
  assert.equal(r.apres.ouverte, false); // refermée à la main : un nouvel affichage ne la rouvre pas
  assert.deepEqual(errs, []);
  await p.close();
});

test('mode essai : l’appli se croit au jour choisi, puis tout redevient comme avant', async () => {
  const { page: p, errors: errs } = await openApp(browser, server.url, { date: '2026-12-16T21:00:00+01:00' });
  const avant = await p.evaluate(() => {
    faites.add(PISTES[0].id);
    enregistrerChoix();
    return localStorage.getItem('tvi3.done');
  });
  // l'essai recharge l'appli : on attend la nouvelle page, pas l'ancienne
  await Promise.all([p.waitForEvent('load'), p.evaluate(() => demarrerEssai('2027-03-21', 960))]);
  await pret(p);
  const pendant = await p.evaluate(() => {
    faites.add(PISTES[1].id);
    enregistrerChoix();
    $('#trkMap').click(); // pas d'enregistrement GPS pendant l'essai
    return {
      jour: aujourdhui(),
      heure: heureTexte(minutesMaintenant()),
      bandeau: !$('#simB').hidden,
      rec: ENREGISTREMENT
    };
  });
  assert.deepEqual(pendant, { jour: '2027-03-21', heure: '16:00', bandeau: true, rec: false });
  await Promise.all([p.waitForEvent('load'), p.evaluate(() => arreterEssai(true))]);
  await pret(p);
  const apres = await p.evaluate(() => ({
    jour: aujourdhui(),
    done: localStorage.getItem('tvi3.done'),
    copie: localStorage.getItem('tvi3.simBk'),
    bandeau: !$('#simB').hidden
  }));
  assert.deepEqual(apres, { jour: '2026-12-16', done: avant, copie: null, bandeau: false });
  assert.deepEqual(errs, []);
  await p.close();
});

test('alerte de retour : reste affichée jusqu’à « J’ai vu »', async () => {
  const r = await page.evaluate(async () => {
    alerteRetour(14, 'Retour : partir avant 16:24');
    await new Promise(f => setTimeout(f, 4000));
    const vue = !$('#retAlert').hidden;
    $('#retAOk').click();
    return { vue, apres: !$('#retAlert').hidden, role: $('#retAlert').getAttribute('role') };
  });
  assert.deepEqual(r, { vue: true, apres: false, role: 'alert' });
});

test('météo : une valeur manquante dans la prévision s’affiche « — », pas « 0 km/h » ni « soleil »', async () => {
  // prévision d'aujourd'hui, valeurs manquantes (null), servie par un faux Open-Meteo puis téléchargée pour de vrai
  // page neuve (comme le test de la requête unique) : l'état de la page partagée ne s'en mêle pas
  const { page: p, errors: errs } = await openApp(browser, server.url);
  const d = await p.evaluate(() => aujourdhui());
  const time = [...Array(24).keys()].map(h => d + 'T' + String(h).padStart(2, '0') + ':00'),
    col = v => time.map(() => v),
    h = {
      time,
      temperature_2m: col(-4),
      wind_speed_10m: col(null),
      wind_gusts_10m: col(null),
      cloud_cover: col(null),
      visibility: col(null),
      freezing_level_height: col(1800),
      snowfall: col(0),
      weather_code: col(0)
    };
  await p.route(/api\.open-meteo\.com/, r =>
    r.fulfill({
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*' },
      body: JSON.stringify([h, h, h].map(x => ({ hourly: x })))
    })
  );
  const r = await p.evaluate(async () => {
    await telechargerMeteo(true);
    const now = $('#tdWx') ? (afficherEcran('vToday'), afficherAujourdhui(), $('#tdWx').textContent) : '',
      actualiser = !!$('#tdWx #wxR'),
      heures = String(meteoHeuresHTML()),
      pret = texteFraicheur(Date.now(), 720, 'Prévision');
    return { now, actualiser, heures, pret };
  });
  await p.close();
  // le bas de la carte (fraîcheur de la prévision, bouton Actualiser) est du HTML, pas du texte affiché tel quel
  assert.doesNotMatch(r.now, /<p|<button/);
  assert.equal(r.actualiser, true);
  assert.match(r.now, /Prévision Open-Meteo de \d\d h \d\d \(à l'instant\)/);
  // « Prêt à partir ? » (avant le séjour) : la même ligne, en texte simple
  assert.match(r.pret, /^Prévision de \d\d h \d\d \(à l'instant\)$/);
  assert.match(r.now, /rafales —/);
  assert.doesNotMatch(r.now, /0 km\/h/);
  assert.doesNotMatch(r.heures, /soleil|0 km\/h/);
  assert.match(r.heures, /—/);
  assert.deepEqual(errs, []);
});

test('Aujourd’hui : la carte utile au moment de la journée s’ouvre d’elle-même', async () => {
  const ouvert = async date => {
    const { page: p } = await openApp(browser, server.url, { date });
    const r = await p.evaluate(() => {
      afficherEcran('vToday');
      return ['tdItin', 'tdWx'].filter(id => $('#' + id) && $('#' + id).open);
    });
    await p.close();
    return r;
  };
  assert.deepEqual(await ouvert('2027-03-22T10:30:00+01:00'), ['tdItin']); // en journée : aller quelque part
  assert.deepEqual(await ouvert('2027-03-22T15:40:00+01:00'), ['tdItin']); // l'après-midi : rentrer (dans la même carte)
  assert.deepEqual(await ouvert('2027-03-22T20:00:00+01:00'), ['tdWx']); // le soir : la météo de demain
  assert.deepEqual(await ouvert('2027-02-10T19:00:00+01:00'), []); // avant le séjour : rien d'imposé
});

test('Itinéraire : « Maintenant » met l’heure actuelle, même après la fermeture ; plus de partie « Où skier »', async () => {
  for (const heure of ['14:32', '20:47']) {
    const { page: p } = await openApp(browser, server.url, { date: `2027-03-22T${heure}:00+01:00` });
    await p.evaluate(() => {
      afficherEcran('vToday');
      $('#tdItin').open = $('#rOpt').open = true;
    });
    await p.fill('#rDep', '11:10');
    await p.click('#rNow');
    const r = await p.evaluate(() => {
      const d = $('#rDep').getBoundingClientRect(),
        n = $('#rNow').getBoundingClientRect();
      return {
        depart: $('#rDep').value,
        resume: $('#rOptSum').textContent.includes('départ ' + $('#rDep').value),
        message: $('#toast').textContent.includes($('#rDep').value),
        chevauche: d.right > n.left,
        natif: getComputedStyle($('#rDep')).appearance,
        ouSkier: /Où skier/.test($('#vToday').textContent)
      };
    });
    await p.close();
    assert.deepEqual(r, {
      depart: heure,
      resume: true,
      message: true,
      chevauche: false,
      natif: 'none',
      ouSkier: false
    });
  }
});
