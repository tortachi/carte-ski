// Deuxième revue : âge de la position (SOS, retour), variante de trajet gardée, croix des messages, alerte neige.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { lancerNavigateur, openApp, serve } from './aide.mjs';

let srv, browser;
before(async () => {
  srv = await serve();
  browser = await lancerNavigateur();
});
after(async () => {
  await browser?.close();
  srv?.close();
});
const ouvrir = opt => openApp(browser, srv.url, { serviceWorkers: 'block', ...opt });
const a = heure => new Date(`2027-03-22T${heure}:00+01:00`);
// GPS simulé au bas de la télécabine des Boisses : capter(), perdre(), et nombre de démarrages
async function avecGps(heure) {
  const r = await ouvrir({ date: `2027-03-22T${heure}:00+01:00` });
  await r.page.evaluate(async () => {
    const n = (await reseau()).lift[REMONTEES.findIndex(l => /Boisses/.test(l.n))][0],
      [longitude, latitude] = deprojeter(RESEAU.X[2 * n], RESEAU.X[2 * n + 1]);
    let recue, erreur;
    window.demarrages = 0;
    Object.defineProperty(navigator.geolocation, 'watchPosition', {
      configurable: true,
      value: (x, y) => ((recue = x), (erreur = y), ++window.demarrages)
    });
    window.capter = () => recue({ coords: { latitude, longitude, accuracy: 8 }, timestamp: Date.now() });
    window.perdre = () => erreur({ code: 3 });
    REGLAGES.home = 'valdaille';
    demarrerGps();
  });
  return r;
}

test('SOS : l’âge de la position avance à l’écran et dans le SMS, sans changer les boutons', async () => {
  const { page: p, errors } = await avecGps('14:00');
  await p.evaluate(() => {
    capter();
    perdre();
    afficherEcran('vSos');
  });
  await p.waitForFunction(() => /moins d'une minute/.test($('#sosAge')?.textContent));
  await p.evaluate(() => (window.bouton = $('#sosSms')));
  await p.clock.setFixedTime(a('14:25'));
  await p.waitForFunction(() => /il y a 25 min/.test($('#sosAge').textContent), null, { timeout: 20000 });
  const r = await p.evaluate(() => ({ sms: decodeURIComponent($('#sosSms').href), meme: bouton === $('#sosSms') }));
  assert.match(r.sms, /Dernière position connue, relevée il y a 25 min/);
  assert.equal(r.meme, true);
  await p.close();
  assert.deepEqual(errors, []);
});

test('retour : position gardée datée, puis refusée quand elle est trop ancienne, GPS relancé', async () => {
  const { page: p, errors } = await avecGps('08:50');
  const carte = () => p.evaluate(() => $('#tdDeadR').textContent.replace(/\s+/g, ' '));
  await p.evaluate(() => {
    capter();
    arreterGps();
  });
  // 40 minutes après : le calcul reste possible, avec l'âge
  await p.clock.setFixedTime(a('09:30'));
  await p.evaluate(() => afficherEcran('vToday'));
  await p.evaluate(() => afficherAujourdhui());
  await p.waitForFunction(() => /Position relevée il y a 40 min/.test($('#tdDeadR').textContent.replace(/\s+/g, ' ')));
  assert.match(await carte(), /Depuis votre dernière position/);
  await p.evaluate(() => $('[data-tact=homego]').click());
  await p.waitForFunction(() => $('#rOut .steps li'));
  assert.equal(await p.evaluate(() => $('#rFrom').selectedOptions[0].text), 'Dernière position connue (il y a 40 min)');
  // six heures après : plus d'heure limite ni de trajet depuis cette position
  await p.evaluate(() => arreterGps());
  await p.clock.setFixedTime(a('15:00'));
  await p.evaluate(() => afficherAujourdhui());
  await p.waitForFunction(() => /trop ancienne/.test($('#tdDeadR').textContent));
  assert.doesNotMatch(await carte(), /Partir avant/);
  const r = await p.evaluate(() => {
    const avant = demarrages;
    $('[data-tact=homego]').click();
    return { gps: demarrages - avant, texte: $('#rOut').textContent };
  });
  assert.equal(r.gps, 1);
  assert.match(r.texte, /il y a 6 h 10 : trop ancienne/);
  // le GPS répond : la carte se refait seule, sans âge
  await p.evaluate(() => capter());
  await p.waitForFunction(() => /Depuis votre position/.test($('#tdDeadR').textContent.replace(/\s+/g, ' ')));
  await p.close();
  assert.deepEqual(errors, []);
});

test('trajet : la variante à skis reste après un signalement ou un changement de niveau', async () => {
  const { page: p, errors } = await ouvrir();
  await p.evaluate(async () => {
    $('#rFrom').value = 'v:val';
    $('#rTo').value = 'v:daille';
    await calculerTrajet({ ski: true });
  });
  const fini = () => p.waitForFunction(() => $('#rOut .res'));
  const skis = () => p.evaluate(() => /sans navette ni train/.test($('#rOut .alt')?.textContent) && !!$('#rFast'));
  assert.equal(await skis(), true);
  await p.evaluate(() => {
    const loin = REMONTEES.find(l => !l.hide && !dernierTrajet.S.steps.some(s => s.id === l.id));
    signalerRemontee(loin.id, 'f');
  });
  await fini();
  assert.equal(await skis(), true, 'après un signalement');
  await p.evaluate(() => $('#rLvl [data-l="3"]').click());
  await fini();
  assert.equal(await skis(), true, 'après un changement de niveau');
  // « Le plus rapide » et une autre arrivée repartent du trajet normal
  await p.evaluate(() => $('#rFast').click());
  await fini();
  assert.equal(await p.evaluate(() => !!$('#rSki')), true);
  await p.evaluate(() => $('#rSki').click());
  await fini();
  await p.evaluate(() => {
    $('#rTo').value = 'v:lac';
    $('#rTo').dispatchEvent(new Event('change'));
  });
  await fini();
  assert.equal(await p.evaluate(() => !!$('#rFast')), false);
  await p.close();
  assert.deepEqual(errors, []);
});

test('messages : la croix fait 44 px et se voit, en clair et en sombre', async () => {
  const { page: p } = await ouvrir();
  for (const colorScheme of ['light', 'dark']) {
    await p.emulateMedia({ colorScheme });
    const r = await p.evaluate(() => {
      avertir('Essai', true);
      const x = $('#toast button'),
        s = getComputedStyle(x);
      return { l: x.offsetWidth, h: x.offsetHeight, fond: s.backgroundColor, texte: s.color };
    });
    assert.deepEqual(r, { l: 44, h: 44, fond: 'rgba(0, 0, 0, 0)', texte: 'rgb(255, 255, 255)' }, colorScheme);
  }
  await p.close();
});

test('météo : « poudreuse demain » seulement avec la neige à venir', async () => {
  const { page: p } = await ouvrir({ date: '2027-03-22T15:00:00+01:00' });
  const alerte = neige =>
    p.evaluate(neige => {
      const time = [],
        snowfall = [];
      for (const j of ['2027-03-22', '2027-03-23'])
        for (let h = 0; h < 24; h++) {
          const t = j + 'T' + String(h).padStart(2, '0') + ':00';
          time.push(t);
          snowfall.push(neige[t] || 0);
        }
      const zero = time.map(() => 0),
        jour = {
          time,
          snowfall,
          visibility: time.map(() => 20000)
        };
      for (const k of [
        'temperature_2m',
        'wind_speed_10m',
        'wind_gusts_10m',
        'cloud_cover',
        'freezing_level_height',
        'weather_code'
      ])
        jour[k] = zero;
      ecrire('tvi3.wx', { t: Date.now(), d: [jour, jour, jour] });
      chargerMeteo();
      return alertesMeteo();
    }, neige);
  const nuit = await alerte({ '2027-03-22T03:00': 15 });
  assert.equal(nuit.length, 1);
  assert.match(nuit[0], /^Neige : 15 cm de fraîche/);
  assert.doesNotMatch(nuit[0], /demain/);
  assert.match(
    (await alerte({ '2027-03-22T22:00': 6, '2027-03-23T04:00': 8 }))[0],
    /^Neige : 14 cm prévus d'ici demain matin.*poudreuse demain/
  );
  assert.deepEqual(await alerte({ '2027-03-23T14:00': 20 }), []);
  await p.close();
});
