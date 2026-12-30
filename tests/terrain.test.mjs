// Comme sur le terrain : un trajet suivi au GPS jusqu'au bout, une journée enregistrée, les navettes touchées.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { browser, openApp, preparer, server } from './aide.mjs';

preparer();
// page dont le GPS ne donne que les positions choisies par le test
const ouvrir = async () => {
  const r = await openApp(browser, server.url);
  await r.page.evaluate(() => {
    navigator.geolocation.watchPosition = () => 1;
  });
  return r;
};
// lance le guidage de Val Claret à La Daille ; renvoie les points de son tracé
const guider = p =>
  p.evaluate(async () => {
    afficherEcran('vToday');
    $('#rFrom').value = 'v:claret';
    $('#rTo').value = 'v:daille';
    await calculerTrajet();
    $('#rGuide').click();
    return GUIDAGE.P;
  });
// place le skieur, et lit la bande de guidage
const placer = (p, x, y) =>
  p.evaluate(
    async ([x, y]) => {
      changerMA_POSITION({ x, y, acc: 10, t: Date.now() });
      await suivreGuidage();
      return { texte: $('#gTxt').textContent, hors: $('#guide').classList.contains('off') };
    },
    [x, y]
  );

test('guidage : suivi de Val Claret à La Daille, de la première remontée à « Vous êtes arrivé »', async () => {
  const { page: p, errors } = await ouvrir();
  const P = await guider(p),
    n = P.length / 2,
    vus = [];
  for (let k = 0; k <= 20; k++) {
    const i = Math.round((k / 20) * (n - 1)),
      r = await placer(p, P[2 * i], P[2 * i + 1]);
    assert.equal(r.hors, false, `hors trajet au point ${i}`);
    if (vus.at(-1) !== r.texte) vus.push(r.texte);
  }
  assert.match(vus[0], /^Prenez ↑ /);
  assert.ok(vus.some(t => t.startsWith('Skiez ')));
  assert.equal(vus.at(-1), 'Vous êtes arrivé');
  assert.equal(new Set(vus).size, vus.length, 'aucune étape ne revient : ' + vus.join(' / '));
  await p.close();
  assert.deepEqual(errors, []);
});

test('guidage : un trajet qui finit par une remontée ou une marche arrive aussi à « Vous êtes arrivé »', async () => {
  const { page: p, errors } = await ouvrir();
  for (const [vers, avant] of [
    ['Le Panoramic', /^Prenez ↑ funiculaire/],
    ['Pharmacie du Val Claret', /^À pied jusqu’à l’arrivée/]
  ]) {
    const P = await p.evaluate(async nom => {
      const { choisirLieuDepuis } = await import(new URL('js/trajet/lieux.js', document.baseURI).href);
      afficherEcran('vToday');
      choisirLieuDepuis('to', POINTS.find(o => o.n === nom).id);
      $('#rFrom').value = 'v:claret';
      await calculerTrajet();
      $('#rGuide').click();
      return GUIDAGE.P;
    }, vers);
    const [x0, y0, x1, y1] = P.slice(-4),
      milieu = await placer(p, (x0 + x1) / 2, (y0 + y1) / 2);
    assert.match(milieu.texte, avant, vers);
    assert.equal((await placer(p, x1, y1)).texte, 'Vous êtes arrivé', vers);
  }
  await p.close();
  assert.deepEqual(errors, []);
});

test('guidage : hors trajet près de l’arrivée, le trajet affiché reste et la distance est juste', async () => {
  const { page: p, errors } = await ouvrir();
  const P = await guider(p);
  await placer(p, P[0], P[1]);
  for (let i = 0; i < 4; i++) {
    const { texte } = await placer(p, 900, 700),
      m = Number(texte.match(/^Hors trajet \((\d+) m\)$/)?.[1]);
    assert.ok(m > 300 && m < 1000, texte);
  }
  assert.ok(await p.evaluate(() => GUIDAGE.P.length > 4));
  await p.close();
  assert.deepEqual(errors, []);
});

test('trace : les pistes descendues sont cochées à l’arrêt, en mode normal et en économie de batterie', async () => {
  const { page: p, errors } = await ouvrir();
  const r = await p.evaluate(async () => {
    const adresse = f => new URL('js/gps/' + f, document.baseURI).href,
      { arreterEnregistrement } = await import(adresse('traces.js')),
      { ajouterPoint, supprimerTrace } = await import(adresse('trace-stockage.js')),
      { deprojeter } = await import(new URL('js/carte/relief.js', document.baseURI).href);
    const sorties = {};
    let t = Date.now();
    const pistes = PISTES.filter(q => q.n && q.L > 1500 && q.s.length === 1).slice(0, 8);
    for (const eco of [false, true]) {
      REGLAGES.eco = eco;
      let reconnues = 0;
      for (const q of pistes) {
        supprimerTrace(aujourdhui());
        faites.clear();
        // une position par seconde, à 50 km/h
        const s = q.s[0];
        t += 60e3; // montée
        let reste = 0;
        for (let i = 2; i < s.length; i += 2) {
          const L = Math.hypot(s[i] - s[i - 2], s[i + 1] - s[i - 1]);
          let d = reste;
          for (; d < L; d += 1.4) {
            const x = s[i - 2] + ((s[i] - s[i - 2]) * d) / L,
              y = s[i - 1] + ((s[i + 1] - s[i - 1]) * d) / L,
              [longitude, latitude] = deprojeter(x, y);
            ajouterPoint({ timestamp: (t += 1000), coords: { longitude, latitude, accuracy: 10 } });
          }
          reste = d - L;
        }
        await arreterEnregistrement();
        if (faites.has(q.id)) reconnues++;
      }
      sorties[eco ? 'eco' : 'normal'] = reconnues + ' sur ' + pistes.length;
    }
    return sorties;
  });
  assert.deepEqual(r, { normal: '8 sur 8', eco: '8 sur 8' });
  await p.close();
  assert.deepEqual(errors, []);
});

test('navettes : arrêts au nom du village, train violet distingué et ses horaires affichés', async () => {
  const { page: p, errors } = await ouvrir();
  await p.waitForSelector('.transports .arret', { state: 'attached' });
  const fiches = await p.evaluate(() =>
    [...document.querySelectorAll('.transports [data-id]')].map(e => {
      ouvrirFiche(e.dataset.id);
      return $('#sheetBody').textContent.replace(/\s+/g, ' ').trim();
    })
  );
  assert.ok(fiches.length > 10);
  for (const f of fiches) assert.doesNotMatch(f, /TSD|TCD|Tufs|voisin/);
  const trains = fiches.filter(f => f.startsWith('Train violet'));
  assert.equal(trains.length, 1);
  assert.match(trains[0], /Tignes 1800 ↔ La Daille.*08:15/);
  assert.ok(fiches.some(f => f.startsWith('Navette gratuite') && f.includes('Val Claret')));
  await p.close();
  assert.deepEqual(errors, []);
});

test('conseils météo : justes par grand froid et par vent fort', async () => {
  const { page: p, errors } = await ouvrir();
  const r = await p.evaluate(async () => {
    const { chargerMeteo } = await import(new URL('js/meteo/meteo.js', document.baseURI).href),
      { meteoDemainHTML } = await import(new URL('js/aujourdhui/demain.js', document.baseURI).href),
      { raisonSecteur } = await import(new URL('js/ski/planning.js', document.baseURI).href);
    const conseil = degres => {
      const h = { time: [] };
      const noms = { temperature_2m: degres, wind_speed_10m: 5, wind_gusts_10m: 15, cloud_cover: 5, visibility: 3e4 };
      Object.assign(noms, { freezing_level_height: 2000, snowfall: 0, weather_code: 0 });
      for (const n in noms) h[n] = [];
      for (const d of [22, 23, 24])
        for (let i = 0; i < 24; i++) {
          h.time.push(`2027-03-${d}T${String(i).padStart(2, '0')}:00`);
          for (const n in noms) h[n].push(noms[n]);
        }
      ecrire('tvi3.wx', { t: Date.now(), d: [h, h, h] });
      chargerMeteo();
      return String(meteoDemainHTML());
    };
    const vent = { gust: 95, cloud: 60, vis: 2e4, night: 0, t: -5, code: 2 };
    return {
      froid: conseil(-6),
      doux: conseil(5),
      foret: raisonSecteur({ hi: 0.5, fo: 0.5 }, vent),
      liaisons: raisonSecteur({ hi: 0.6, fo: 0.1 }, vent)
    };
  });
  assert.match(r.froid, /Grand beau et froid/);
  assert.doesNotMatch(r.froid, /décaille/);
  assert.match(r.doux, /décaille/);
  assert.match(r.foret, /95 km\/h.*sous les arbres/);
  assert.match(r.liaisons, /liaisons risquent de fermer/);
  await p.close();
  assert.deepEqual(errors, []);
});
