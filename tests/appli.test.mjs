// Tests dans un vrai navigateur (Chromium ou WebKit via Playwright, voir tests/aide.mjs) : démarrage, calcul de trajet, réglages.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { lancerNavigateur, openApp, pret, serve } from './aide.mjs';
import { NOUVEAUTES as NOUVEAUTES_TEST } from '../js/base/nouveautes.js';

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

test("l'appli démarre sans erreur et affiche la carte", async () => {
  assert.deepEqual(errors, []);
  const n = await page.evaluate(() => ({
    pistes: document.querySelectorAll('#gP .piste').length,
    lifts: REMONTEES.length
  }));
  assert.ok(n.pistes > 250, `${n.pistes} pistes dessinées`);
  assert.ok(n.lifts > 50);
});

test('chaque onglet s’affiche sans erreur', async () => {
  for (const v of ['vToday', 'vMe', 'vMap']) {
    await page.evaluate(v => afficherEcran(v), v);
    assert.ok(await page.evaluate(v => document.getElementById(v).classList.contains('on'), v), v);
    // du HTML échappé deux fois se verrait en texte : « <b>… » ou « &lt; »
    const txt = await page.evaluate(v => {
      const el = document.getElementById(v);
      el.querySelectorAll('details').forEach(d => (d.open = true));
      return el.innerText;
    }, v);
    assert.doesNotMatch(txt, /<\/?[a-z]+[\s>]|&(lt|gt|amp|quot|#\d+);/, v);
  }
  assert.deepEqual(errors, []);
});

test('Chercher : le menu « Afficher » ne garde qu’une couleur de piste ou un type de remontée', async () => {
  const r = await page.evaluate(() => {
    $('#srchBtn').click();
    $('#q').value = '';
    const voir = v => {
      $('#kind').value = v;
      $('#kind').dispatchEvent(new Event('change'));
      return {
        titres: [...document.querySelectorAll('#list .grp h3')].map(h => h.textContent.trim()),
        ids: [...document.querySelectorAll('#list [data-act="show"]')].map(b => b.dataset.id)
      };
    };
    const rouges = voir('p:r'),
      tsieges = voir('l:Télésiège'),
      tout = voir('');
    afficherEcran('vMap');
    return {
      options: [...$('#kind').options].map(o => o.value),
      rouges,
      tsieges,
      tout,
      nbRouges: PISTES.filter(p => p.n && p.c === 'r').length,
      tsiegesOk: tsieges.ids.every(id => REMONTEES.find(l => l.id === id)?.t === 'Télésiège')
    };
  });
  assert.ok(r.options.includes('p:h') && r.options.includes('l:Télécabine'));
  assert.deepEqual(r.rouges.titres, [`Rouges (${r.nbRouges})`]);
  assert.equal(r.rouges.ids.length, r.nbRouges);
  assert.equal(r.tsieges.titres.length, 1);
  assert.match(r.tsieges.titres[0], /^Télésièges \(\d+\)$/);
  assert.ok(r.tsieges.ids.length > 10 && r.tsiegesOk);
  assert.ok(r.tout.titres.length >= 6);
});

test('plan schématique : s’ouvre, étiquettes sans chevauchement, toucher = fiche, calques respectés, retour', async () => {
  await page.evaluate(() => afficherEcran('vMap'));
  await page.click('#bSch');
  await page.waitForSelector('#schE .se', { state: 'attached' });
  const r = await page.evaluate(() => {
    const boites = [...document.querySelectorAll('#schE .se')]
      .filter(e => e.style.display !== 'none')
      .map(e => e.querySelector('rect').getBoundingClientRect());
    let chevauchent = 0;
    boites.forEach((a, i) =>
      boites.slice(i + 1).forEach(b => {
        if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) chevauchent++;
      })
    );
    const piste = document.querySelector('#schP .sp.pr'),
      id = piste.dataset.id;
    piste.querySelector('.sc-hit').dispatchEvent(new MouseEvent('click', { bubbles: true }));
    return {
      pistes: document.querySelectorAll('#schP .sp').length,
      remontees: document.querySelectorAll('#schL .sl').length,
      visibles: boites.length,
      chevauchent,
      id,
      fiche:
        $('#sheet').classList.contains('on') && $('#sheet').textContent.includes(PISTES.find(p => p.id === id).n || '')
    };
  });
  assert.equal(r.pistes, await page.evaluate(() => PISTES.length));
  assert.ok(r.remontees > 50);
  assert.ok(r.visibles >= 10, `${r.visibles} étiquettes visibles`);
  assert.equal(r.chevauchent, 0);
  assert.equal(r.fiche, true);
  // calque « Rouges » masqué sur la carte : masqué aussi sur le plan, à la prochaine ouverture
  const masque = await page.evaluate(async () => {
    $('#xsch').click();
    filtres.r = 0;
    await ouvrirSchema();
    const vis = getComputedStyle(document.querySelector('#schP .sp.pr')).display;
    filtres.r = 1;
    return vis;
  });
  assert.equal(masque, 'none');
  // le bouton retour du téléphone ferme le plan
  await page.evaluate(() => fermerFiche());
  await page.goBack();
  await page.waitForFunction(() => !$('#vsch').classList.contains('on'));
});

test('itinéraires « Idées de journées » : toutes les pistes citées existent', async () => {
  const miss = await page.evaluate(() =>
    IDEES.filter(it => pistesIdee(it).length !== it.p.length).map(
      it => `${it.id} : ${pistesIdee(it).length} pistes trouvées sur ${it.p.length}`
    )
  );
  assert.deepEqual(miss, []);
});

test('trajet : durée cohérente avec le détail des étapes, et pistes du bon niveau', async () => {
  const r = await page.evaluate(async () => {
    const G = await reseau();
    const R = dijkstra(G, noeudsDuLieu(G, 'v:val'), noeudsDuLieu(G, 'v:lac'), 540, 2);
    const S = resumerTrajet(G, R);
    const tooHard = R.path.filter(j => (G.ty[j] === 0 || G.ty[j] === 5) && rangPiste(PISTES[G.rf[j]]) > 2).length;
    return { t: R.t, sum: S.steps.reduce((a, s) => a + s.sec, 0), lifts: S.lifts, tooHard };
  });
  assert.ok(r.t > 20 * 60 && r.t < 3 * 3600, `durée ${r.t} s`);
  assert.ok(Math.abs(r.sum - r.t) < 1, `étapes ${r.sum} s pour ${r.t} s`);
  assert.ok(r.lifts >= 1);
  assert.equal(r.tooHard, 0, 'une piste noire empruntée au niveau rouge');
});

test('heure limite de retour : on peut encore partir à l’heure trouvée, plus 3 minutes après', async () => {
  const r = await page.evaluate(async () => {
    const G = await reseau();
    const src = [G.lift[REMONTEES.findIndex(l => l.n === 'Grande Motte')][1]],
      dst = noeudsDuLieu(G, 'v:daille');
    const D = dernierDepart(G, src, dst, 3);
    const last = D.ski + 5; // dernierDepart garde 5 min de marge
    return {
      D,
      okAt: !!dijkstra(G, src, dst, last, 3, { noTrain: true }),
      okAfter: !!dijkstra(G, src, dst, last + 3, 3, { noTrain: true })
    };
  });
  assert.ok(r.D && r.D.ski !== null, JSON.stringify(r.D));
  assert.ok(r.okAt, 'pas de trajet à l’heure limite annoncée');
  assert.ok(!r.okAfter, 'un trajet existe encore après l’heure limite');
});

test('réglages : les dates du séjour se changent et sont gardées', async () => {
  await page.evaluate(() => afficherEcran('vMe'));
  await page.fill('#sFrom', '2027-02-27');
  await page.fill('#sTo', '2027-03-06');
  await page.locator('#sTo').dispatchEvent('change');
  const r = await page.evaluate(() => ({
    stay: { ...SEJOUR },
    saved: JSON.parse(localStorage.getItem('tvi3.set')),
    label: document.getElementById('stayLbl').textContent,
    days: joursSejour().length
  }));
  assert.deepEqual(r.stay, { from: '2027-02-27', to: '2027-03-06' });
  assert.equal(r.saved.from, '2027-02-27');
  assert.equal(r.label, 'Du 27 février au 6 mars.');
  assert.equal(r.days, 8);
  // un dernier jour avant le premier est refusé
  await page.fill('#sTo', '2027-02-01');
  await page.locator('#sTo').dispatchEvent('change');
  assert.equal(await page.evaluate(() => SEJOUR.to), '2027-03-06');
  assert.deepEqual(errors, []);
});

test('sauvegarde : un fichier étranger est refusé, une vraie sauvegarde est reconnue', async () => {
  const r = await page.evaluate(async () => {
    const f = (o, n = 's.json') => new File([JSON.stringify(o)], n, { type: 'application/json' });
    await choisirSauvegarde(f({ hello: 1 }));
    const refused = !document.getElementById('dlgBk').classList.contains('on');
    await choisirSauvegarde(
      f({ app: 'carte-ski', v: 1, data: { 'tvi3.done': '["p:chardons"]', 'autre.cle': '1', 'tvi3.x<y': '1' } })
    );
    const opened = document.getElementById('dlgBk').classList.contains('on');
    const kept = Object.keys(sauvegardeEnAttente || {});
    document.getElementById('bkCancel').click();
    return { refused, opened, kept };
  });
  assert.ok(r.refused);
  assert.ok(r.opened);
  assert.deepEqual(r.kept, ['tvi3.done'], 'seules les clés de l’appli sont importées');
});

test('emojis : un nom coupé à 40 caractères ne casse jamais un emoji', async () => {
  const r = await page.evaluate(() => {
    const s = 'a'.repeat(39) + '🎿🎿';
    return { cut: couper(s, 40), bad: /[\uD800-\uDBFF]$/.test(couper(s, 40)) };
  });
  assert.equal(r.cut, 'a'.repeat(39) + '🎿');
  assert.equal(r.bad, false);
});

test('sauvegarde : si la mémoire sature pendant un import « Remplacer », rien n’est perdu', async () => {
  const r = await page.evaluate(() => {
    localStorage.setItem('tvi3.done', '["p:chardons"]');
    localStorage.setItem('tvi3.pois', '[{"id":"m1","n":"Chez nous","t":"rdv","x":1,"y":2}]');
    const before = { done: localStorage.getItem('tvi3.done'), pois: localStorage.getItem('tvi3.pois') };
    // mémoire pleine simulée : toute écriture de la sauvegarde importée échoue
    const real = Storage.prototype.setItem;
    let armed = true;
    Storage.prototype.setItem = function (k, v) {
      if (armed && k === 'tvi3.fav') throw new DOMException('plein', 'QuotaExceededError');
      return real.call(this, k, v);
    };
    sauvegardeEnAttente = { 'tvi3.done': '["p:autre"]', 'tvi3.fav': '["p:x"]' };
    try {
      appliquerSauvegarde('replace');
    } finally {
      armed = false;
      Storage.prototype.setItem = real;
    }
    return { before, after: { done: localStorage.getItem('tvi3.done'), pois: localStorage.getItem('tvi3.pois') } };
  });
  assert.deepEqual(r.after, r.before);
  assert.deepEqual(errors, []);
});

test('bouton retour : ferme la fiche, puis revient à la carte au lieu de quitter', async () => {
  await page.evaluate(() => {
    afficherEcran('vMap');
    ecrireFiche('p:chardons');
  });
  await page.goBack();
  await page.waitForTimeout(150);
  assert.equal(await page.evaluate(() => document.getElementById('sheet').classList.contains('on')), false);
  await page.evaluate(() => afficherEcran('vToday'));
  await page.goBack();
  await page.waitForTimeout(150);
  assert.equal(await page.evaluate(() => document.getElementById('vMap').classList.contains('on')), true);
  assert.ok(page.url().startsWith('http://127.0.0.1'), 'toujours dans l’appli');
  assert.deepEqual(errors, []);
});

test('rappel de sauvegarde : affiché sans sauvegarde récente, masqué juste après un export', async () => {
  const r = await page.evaluate(() => {
    faites.add('p:chardons');
    localStorage.removeItem('tvi3.bkT');
    const before = carteSauvegarde() !== '';
    localStorage.setItem('tvi3.bkT', String(Date.now()));
    const after = carteSauvegarde() !== '';
    faites.delete('p:chardons');
    localStorage.removeItem('tvi3.bkT');
    return { before, after };
  });
  assert.equal(r.before, true);
  assert.equal(r.after, false);
  assert.deepEqual(errors, []);
});

test('« Tout effacer » efface aussi dates, traces et anciennes données, mais garde les réglages', async () => {
  await page.evaluate(() => {
    localStorage.setItem('tvi3.doneAt', '{"p:chardons":"2027-03-21"}');
    ecrireBrut('tvi3.trk.2027-03-21', '[[36000,1,2,5]]');
    localStorage.setItem('tvi2.done', '["p:chardons"]');
    localStorage.setItem('tvi3.done', '["p:chardons"]');
    document.getElementById('reset').click();
  });
  await Promise.all([
    page.waitForEvent('load'),
    page.evaluate(() => document.querySelector('#fReset button[type=submit]').click())
  ]);
  await page.waitForFunction(() => typeof PISTES !== 'undefined' && PISTES.length);
  const r = await page.evaluate(() => ({
    keys: cles().filter(k => /doneAt|trk|tvi2/.test(k)),
    stored: localStorage.getItem('tvi3.done'),
    set: !!localStorage.getItem('tvi3.set'),
    done: faites.size
  }));
  assert.deepEqual(r.keys, []);
  assert.ok(r.set, 'réglages gardés');
  assert.equal(r.done, 0);
  assert.equal(r.stored, '[]');
  assert.deepEqual(errors, []);
});

test('dates : un jour qui n’existe pas est refusé', async () => {
  const r = await page.evaluate(() =>
    ['2027-02-28', '2028-02-29', '2027-02-29', '2027-02-30', '2027-04-31', '2027-13-01', '27-03-01'].map(estJour)
  );
  assert.deepEqual(r, [true, true, false, false, false, false, false]);
});

test('fuseau horaire : un téléphone réglé sur New York affiche quand même l’heure de la station', async () => {
  const { page: p, errors: errs } = await openApp(browser, server.url, { timezoneId: 'America/New_York' });
  const r = await p.evaluate(() => ({
    now: minutesMaintenant(),
    today: aujourdhui(),
    tomorrow: demain(),
    // 10:30 à Paris le 22 mars (heure d'hiver, UTC+1) et le 1er juillet (heure d'été, UTC+2)
    winter: new Date(heureParis('2027-03-22', 37800)).toISOString(),
    summer: new Date(heureParis('2027-07-01', 37800)).toISOString(),
    days: (() => {
      SEJOUR.from = '2027-03-27';
      SEJOUR.to = '2027-03-29'; // passage à l'heure d'été le 28 mars
      return joursSejour();
    })()
  }));
  await p.close();
  assert.equal(r.now, 630, '10:30 à Paris');
  assert.equal(r.today, '2027-03-22');
  assert.equal(r.tomorrow, '2027-03-23');
  assert.equal(r.winter, '2027-03-22T09:30:00.000Z');
  assert.equal(r.summer, '2027-07-01T08:30:00.000Z');
  assert.deepEqual(r.days, ['2027-03-27', '2027-03-28', '2027-03-29']);
  assert.deepEqual(errs, []);
});

test('journal des erreurs : une erreur dans un bouton est signalée et gardée', async () => {
  const { page: p } = await openApp(browser, server.url);
  await p.evaluate(() => {
    const b = document.createElement('button');
    b.onclick = () => {
      throw new Error('panne de test');
    };
    document.body.append(b);
    b.click();
  });
  await p.evaluate(() => {
    Promise.reject(new Error('promesse de test')); // rejet que personne ne rattrape
  });
  await p.waitForTimeout(100);
  const r = await p.evaluate(() => {
    afficherEcran('vMe');
    return {
      log: JSON.parse(localStorage.getItem('tvi3.err')).map(e => e.m),
      shown: !document.getElementById('sErr').hidden,
      items: document.querySelectorAll('#errList li').length,
      toast: document.getElementById('toast').textContent,
      exported: clesSauvegarde().includes('tvi3.err')
    };
  });
  await p.close();
  assert.ok(r.log.some(m => m.includes('panne de test')));
  assert.ok(r.log.some(m => m.includes('promesse de test')));
  assert.ok(r.shown);
  assert.equal(r.items, 2);
  assert.match(r.toast, /Journal des erreurs/);
  assert.equal(r.exported, false, 'le journal ne part pas dans les sauvegardes');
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

test('accessibilité : listes en vrais boutons, focus gardé dans les fenêtres puis rendu', async () => {
  const { page: p, errors: errs } = await openApp(browser, server.url);
  await p.evaluate(() => afficherEcran('vMe'));
  const divs = await p.evaluate(() => document.querySelectorAll('div.nm, span.chip[data-act]').length);
  assert.equal(divs, 0, 'plus aucun élément cliquable inaccessible au clavier');
  await p.focus('#reset');
  await p.keyboard.press('Enter');
  await p.waitForTimeout(50);
  const inside = () => p.evaluate(() => document.getElementById('dlgReset').contains(document.activeElement));
  assert.ok(await inside(), 'le focus entre dans la fenêtre');
  for (let i = 0; i < 6; i++) await p.keyboard.press('Tab');
  assert.ok(await inside(), 'Tab ne sort pas de la fenêtre');
  await p.keyboard.press('Escape');
  await p.waitForTimeout(50);
  assert.equal(await p.evaluate(() => document.activeElement.id), 'reset', 'le focus revient au bouton');
  const avis = await p.evaluate(() => {
    avertir('x');
    const t = document.getElementById('toast');
    return [t.getAttribute('role'), t.getAttribute('aria-live')];
  });
  assert.deepEqual(avis, ['status', 'polite']);
  await p.close();
  assert.deepEqual(errs, []);
});

test('place mémoire : affichée dans Séjour › Sauvegarde, en alerte au-delà de 80 %', async () => {
  const { page: p } = await openApp(browser, server.url);
  const r = await p.evaluate(() => {
    afficherEcran('vMe');
    const normal = document.getElementById('bkMem').textContent;
    localStorage.setItem('tvi3.essai', 'x'.repeat(4.2e6));
    afficherPlace();
    const full = document.getElementById('bkMem').textContent;
    localStorage.removeItem('tvi3.essai');
    return { normal, full };
  });
  await p.close();
  assert.match(r.normal, /Mo sur environ 5 Mo \(\d+ %\)\.$/);
  assert.match(r.full, /Presque plein/);
});

test('stockage : traces GPS et météo dans IndexedDB, déplacées depuis localStorage, gardées au redémarrage', async () => {
  const { page: p, errors: errs } = await openApp(browser, server.url);
  // une ancienne version avait rangé une trace dans localStorage
  await p.evaluate(() => localStorage.setItem('tvi3.trk.2027-03-19', '[[36000,1,2,5]]'));
  await p.reload();
  await p.waitForFunction(() => typeof PISTES !== 'undefined' && PISTES.length);
  const r = await p.evaluate(async () => {
    const lu = (k, v) =>
      new Promise(res => {
        const o = indexedDB.open('carte-ski', 1);
        o.onsuccess = () => {
          const q = o.result.transaction('kv').objectStore('kv').get(k);
          q.onsuccess = () => res(q.result ?? v);
        };
      });
    ecrire('tvi3.trk.2027-03-18', [[1, 2, 3, 4]]);
    await new Promise(res => setTimeout(res, 100));
    return {
      ls: localStorage.getItem('tvi3.trk.2027-03-19'),
      idb: await lu('tvi3.trk.2027-03-19', null),
      jours: joursAvecTrace(),
      ecrit: await lu('tvi3.trk.2027-03-18', null)
    };
  });
  await p.reload();
  await p.waitForFunction(() => typeof PISTES !== 'undefined' && PISTES.length);
  const apres = await p.evaluate(() => lire('tvi3.trk.2027-03-18', null));
  await p.close();
  assert.equal(r.ls, null, 'plus dans localStorage');
  assert.equal(r.idb, '[[36000,1,2,5]]', 'déplacée dans IndexedDB');
  assert.deepEqual(r.jours, ['2027-03-19', '2027-03-18']);
  assert.equal(r.ecrit, '[[1,2,3,4]]');
  assert.deepEqual(apres, [[1, 2, 3, 4]], 'relue au démarrage suivant');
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
    changerMETEO(null);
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

test('sécurité : la page déclare une CSP stricte pour les scripts', async () => {
  const csp = await page.evaluate(
    () => document.querySelector('meta[http-equiv="Content-Security-Policy"]')?.content || ''
  );
  assert.match(csp, /script-src 'self'(;|$)/);
  assert.match(csp, /object-src 'none'/);
  // tout l'appli a démarré et a été utilisée par les tests précédents sans aucun blocage de la CSP
  assert.deepEqual(errors, []);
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

test('carte hors ligne : un réseau qui ne répond plus ne bloque pas le bouton', async () => {
  const { page: p, errors: errs } = await openApp(browser, server.url);
  await p.unroute(/^https?:\/\/(?!127\.0\.0\.1)/);
  await p.route(/data\.geopf\.fr/, () => {}); // aucune réponse, jamais
  const r = await p.evaluate(async () => {
    DELAI_TUILE = 300;
    const t = performance.now();
    await telechargerHorsLigne(['66000/47000', '66001/47000', '66002/47000']);
    return { busy: horsLigneEnCours, ms: performance.now() - t, toast: $('#toast').textContent };
  });
  await p.close();
  assert.equal(r.busy, false, 'bouton libéré');
  assert.ok(r.ms < 5000, `terminé en ${Math.round(r.ms)} ms`);
  assert.match(r.toast, /6 échecs/);
  assert.deepEqual(errs, []);
});

test('vue 3D : un double appui ne la crée qu’une fois, la fermeture libère tout', async () => {
  const { page: p, errors: errs } = await openApp(browser, server.url);
  // three.js est un module chargé à la première ouverture : une seule demande, même pour deux appuis
  let demandes = 0;
  p.on('request', q => q.url().endsWith('/vendor/three.js') && demandes++);
  const r = await p.evaluate(async () => {
    afficherEcran('vMap');
    // une création de la vue 3D = un contexte WebGL demandé
    let made = 0;
    const real = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (t, ...a) {
      if (/webgl/.test(t)) made++;
      return real.call(this, t, ...a);
    };
    await Promise.all([ouvrir3d(), ouvrir3d()]);
    const ok1 = !!VUE_3D,
      labels = document.querySelectorAll('#lab3d > *').length,
      cv1 = $('#c3d');
    fermer3d();
    const after = { t3: VUE_3D, labels: document.querySelectorAll('#lab3d > *').length, newCanvas: $('#c3d') !== cv1 };
    await ouvrir3d(); // rouvrir après fermeture
    const ok2 = !!VUE_3D && $('#v3d').classList.contains('on');
    fermer3d();
    return { made, ok1, labels, after, ok2 };
  });
  await p.close();
  assert.equal(r.made, 2, 'une création par ouverture, pas deux pour un double appui');
  assert.ok(r.ok1 && r.ok2);
  assert.equal(demandes, 1, 'three.js demandé une seule fois au serveur');
  assert.ok(r.labels > 0);
  assert.deepEqual(r.after, { t3: null, labels: 0, newCanvas: true });
  assert.deepEqual(errs, []);
});

test('journal des erreurs : pas de boucle si l’affichage du journal plante', async () => {
  const { page: p } = await openApp(browser, server.url);
  const r = await p.evaluate(() => {
    let calls = 0;
    surErreurNotee(() => {
      calls++;
      throw new Error('affichage cassé');
    });
    noterErreur('première');
    return { calls, busy: erreurEnCours, n: JSON.parse(localStorage.getItem('tvi3.err')).length };
  });
  await p.close();
  assert.deepEqual(r, { calls: 1, busy: false, n: 1 });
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

test('accessibilité : barre d’onglets en navigation, onglet courant annoncé', async () => {
  const r = await page.evaluate(() => {
    afficherEcran('vToday');
    return {
      onglets: document.querySelectorAll('#tabs button').length,
      roles: document.querySelectorAll('#tabs [role]').length,
      cur: [...document.querySelectorAll('#tabs [aria-current=page]')].map(b => b.dataset.v),
      now: $('#rNow').getAttribute('aria-label')
    };
  });
  assert.deepEqual(r, { onglets: 3, roles: 0, cur: ['vToday'], now: 'Partir maintenant' });
});

test('Aujourd’hui : chaque carte une seule fois, sans erreur affichée d’office', async () => {
  const r = await page.evaluate(() => {
    afficherEcran('vToday');
    const n = q => document.querySelectorAll(q).length;
    return {
      aller: n('#tdGo'),
      mine: n('#tdDay'),
      // « Aller à… » est ouvert d'office pendant le séjour seulement (un test précédent a changé les dates)
      ouvert: $('#tdGo').open === (aujourdhui() >= SEJOUR.from && aujourdhui() <= SEJOUR.to),
      best: n('#tdBest'),
      wx: n('#tdWx'),
      heure: n('#cT'),
      actualiser: n('#wxR'),
      depart: $('#tdFrom') ? $('#tdFrom').value : 'absent',
      maison: n('[data-tact=homego]'),
      erreur: /impossible|aucun trajet/i.test($('#tdOut').textContent)
    };
  });
  assert.deepEqual(r, {
    aller: 1,
    mine: 1,
    ouvert: true,
    maison: 1,
    best: 1,
    wx: 1,
    heure: 1,
    actualiser: 1,
    depart: '',
    erreur: false
  });
});

test('Aujourd’hui : « Itinéraire vers la maison » remplit « Aller à… »', async () => {
  const r = await page.evaluate(() => {
    afficherEcran('vToday');
    departHeureLimite = '';
    $('[data-tact=homego]').click();
    const sansDepart = /D'où partez-vous/.test($('#rOut').textContent);
    departHeureLimite = 'v:lac';
    $('[data-tact=homego]').click();
    return { sansDepart, de: $('#rFrom').value, a: $('#rTo').value, ouvert: $('#tdGo').open };
  });
  assert.deepEqual(r, { sansDepart: true, de: 'v:lac', a: 'home:', ouvert: true });
  await page.waitForFunction(() => !/Calcul…/.test($('#rOut').textContent));
  assert.match(await page.evaluate(() => $('#rOut').textContent), /arrivée/);
});

test('navettes : tracé le long des routes, arrêts traversés, option « sans navette »', async () => {
  const r = await page.evaluate(async () => {
    const G = await reseau(),
      net = reseauNavettes(G),
      run = (a, b, dep) => {
        const R = dijkstra(G, noeudsDuLieu(G, a), noeudsDuLieu(G, b), dep, 3);
        return R && resumerTrajet(G, R).steps;
      };
    // Daille → Fornet : navette directe du réseau, qui passe par Val d'Isère
    const S = run('v:daille', 'v:fornet', 600),
      bus = S && S.find(s => s.kind === 'bus');
    REGLAGES.nobus = true;
    const S2 = run('v:daille', 'v:fornet', 600);
    const tr = run('v:1800', 'v:daille', 1000);
    REGLAGES.nobus = false;
    return {
      lignes: net.geo.size,
      lab: bus && bus.lab,
      pts: bus ? bus.pts.length / 2 : 0,
      sansBus: !!S2 && !S2.some(s => s.kind === 'bus'),
      sansTrain: !tr || !tr.some(s => s.kind === 'bus')
    };
  });
  assert.equal(r.lignes, 18); // 8 lignes + Daille ↔ Fornet, dans les deux sens
  assert.match(r.lab, /La Daille → Le Fornet \(via Val d'Isère\)/);
  assert.ok(r.pts > 10, r.pts + ' points');
  assert.ok(r.sansBus && r.sansTrain);
});

test('Aujourd’hui : cartes repliables, défilement sans décaler l’écran', async () => {
  const r = await page.evaluate(async () => {
    afficherEcran('vToday');
    modeIdees('J');
    await new Promise(r => requestAnimationFrame(() => setTimeout(r, 50)));
    return {
      repliables: ['#tdHome', '#tdBest', '#tdWx'].map(q => $(q) && $(q).tagName),
      main: document.querySelector('main').scrollTop,
      journee: $('#tdDay').open
    };
  });
  assert.deepEqual(r, { repliables: ['DETAILS', 'DETAILS', 'DETAILS'], main: 0, journee: true });
});

test('itinéraire : une piste découpée dans OSM n’apparaît qu’une fois', async () => {
  const r = await page.evaluate(async () => {
    const G = await reseau();
    REGLAGES.nobus = true;
    const R = dijkstra(G, noeudsDuLieu(G, 'v:valdaille'), noeudsDuLieu(G, 'v:lac'), 753, 2);
    REGLAGES.nobus = false;
    const S = resumerTrajet(G, R).steps;
    return {
      doublons: S.filter((s, i) => i && s.kind === 'p' && S[i - 1].kind === 'p' && s.lab === S[i - 1].lab).map(
        s => s.lab
      ),
      henri: S.filter(s => s.lab === 'Henri').length,
      sansNom: S.filter(s => s.kind === 'p' && /^Piste /.test(s.lab)).length
    };
  });
  assert.deepEqual(r, { doublons: [], henri: 1, sansNom: 0 });
});

test('Ma journée : explique pourquoi une piste est inaccessible (navette, niveau)', async () => {
  const r = await page.evaluate(async () => {
    const st = { ...REGLAGES },
      day = { ...JOURNEE, list: [...JOURNEE.list] };
    Object.assign(REGLAGES, { lvl: 1, nobus: true, home: 'aqua' });
    Object.assign(JOURNEE, {
      list: [PISTES.find(p => p.n === 'Aiguille Pers').id],
      from: 'home:',
      dep: '09:00',
      lunch: ''
    });
    afficherJournee();
    await optimiserJournee();
    const a = $('#dOut').textContent;
    REGLAGES.nobus = false;
    const G = await reseau(),
      top = PISTES.find(p => p.n === 'Aiguille Pers'),
      s = segmentPrincipal(top);
    const b = raisonSansTrajet(
      G,
      noeudsDuLieu(G, 'v:daille'),
      [noeudSurPiste(G, PISTES.indexOf(top), s[0], s[1])],
      540,
      1
    );
    Object.assign(REGLAGES, st);
    Object.assign(JOURNEE, day);
    afficherJournee();
    return { a, b };
  });
  assert.match(r.a, /Aiguille Pers n'est pas accessible sans navette/);
  assert.doesNotMatch(r.a, /Fin vers|remontées fermées/);
  assert.ok(typeof r.b === 'string' && r.b.length > 0, r.b);
});

test('Séjour : une seule rangée de chiffres, suivi GPS masqué hors enregistrement', async () => {
  await page.evaluate(() => afficherEcran('vMe'));
  await page.waitForSelector('#stats .stat');
  const r = await page.evaluate(() => {
    return {
      tuiles: document.querySelectorAll('#stats .stat').length,
      trk: $('#trkStats').hidden
    };
  });
  assert.deepEqual(r, { tuiles: 4, trk: true });
});

test('Prêt à partir : affiché la semaine avant le séjour seulement', async () => {
  const vu = async date => {
    const { page: p, errors: errs } = await openApp(browser, server.url, { date });
    const r = await p.evaluate(() => {
      afficherEcran('vToday');
      return { liste: !!$('#tdReady'), install: /Installer la carte/.test($('#tdTop').textContent) };
    });
    assert.deepEqual(errs, []);
    await p.close();
    return r;
  };
  assert.deepEqual(await vu('2027-03-15T19:00:00+01:00'), { liste: true, install: false }); // J-5 : la ligne remplace la carte « Installer »
  assert.equal((await vu('2027-03-05T19:00:00+01:00')).liste, false); // J-15
  assert.equal((await vu('2027-03-22T10:30:00+01:00')).liste, false); // pendant le séjour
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
    $('#trkB').click(); // pas d'enregistrement GPS pendant l'essai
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

test('mentions : non officielle, sécurité, confidentialité, hébergeur ; aperçu de lien déclaré', async () => {
  const r = await page.evaluate(() => {
    const t = $('#sApropos').textContent;
    const og = n => document.querySelector(`meta[property="og:${n}"]`)?.content || '';
    return {
      officielle: /non officielle/.test(t),
      securite: /ne remplace/.test(t),
      confidentialite: /adresse IP/.test(t),
      hebergeur: /GitHub, Inc\./.test(t),
      image: og('image').startsWith('https://'),
      envoyer: !!$('#errSend')
    };
  });
  assert.deepEqual(r, {
    officielle: true,
    securite: true,
    confidentialite: true,
    hebergeur: true,
    image: true,
    envoyer: true
  });
});

test('maison : celle proposée par une ancienne version est gardée sur le téléphone', async () => {
  const { page: p } = await openApp(browser, server.url);
  await p.evaluate(() => {
    localStorage.setItem('tvi3.maisonSaison', JSON.stringify('aqua'));
    localStorage.setItem('tvi3.set', JSON.stringify({ lvl: 3 }));
  });
  await p.reload();
  await pret(p);
  const r = await p.evaluate(() => [REGLAGES.home, JSON.parse(localStorage.getItem('tvi3.set')).home]);
  assert.deepEqual(r, ['aqua', 'aqua']);
  await p.close();
});

test('survol 3D : suit l’itinéraire de la journée, s’arrête au doigt, rend la main', async () => {
  const { page: p, errors: errs } = await openApp(browser, server.url);
  const r = await p.evaluate(async () => {
    JOURNEE.list = PISTES.filter(x => ['Coupe du Monde', 'Double M'].includes(x.n)).map(x => x.id);
    afficherEcran('vIt');
    modeIdees('J');
    await optimiserJournee();
    $('#dShow').click();
    const bouton = !$('#bannerFly').hidden;
    await ouvrir3d();
    const c0 = $('#c3d');
    VUE_3D.fly();
    await new Promise(f => setTimeout(f, 2500));
    const vol = $('#flybar').classList.contains('on') && $('#flyTxt').textContent.length > 0;
    const vitesses = [1, 2, 3].map(() => ($('#flyS').click(), $('#flyS').textContent)).join(' ');
    c0.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 1 }));
    const arret = !$('#flybar').classList.contains('on');
    fermer3d();
    $('#bannerX').click(); // itinéraire fermé : plus de bouton de survol en 3D
    await ouvrir3d();
    const sansItineraire = $('#fly3d').hidden;
    fermer3d();
    return { bouton, vol, vitesses, arret, sansItineraire };
  });
  await p.close();
  assert.deepEqual(r, { bouton: true, vol: true, vitesses: '×2 ×4 ×1', arret: true, sansItineraire: true });
  assert.deepEqual(errs, []);
});

test('3D : si l’appli s’est arrêtée net 3D ouverte, la 3D suivante est plus légère', async () => {
  const { page: p } = await openApp(browser, server.url);
  await p.evaluate(async () => {
    afficherEcran('vMap');
    await ouvrir3d(); // ouverte : drapeau posé ; on « plante » en rechargeant sans fermer
  });
  assert.equal(await p.evaluate(() => localStorage.getItem('tvi3.q3run')), '1');
  // un arrêt brutal (mémoire saturée) ne prévient pas : le drapeau reste. Un rechargement normal l'efface,
  // donc on le remet juste avant le démarrage suivant pour simuler le plantage.
  await p.addInitScript(() => localStorage.setItem('tvi3.q3run', '1'));
  await p.reload();
  await pret(p);
  const r = await p.evaluate(() => [lire('tvi3.q3', ''), localStorage.getItem('tvi3.q3run')]);
  assert.deepEqual(r, ['low', null]);
  await p.close();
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

test('météo : une valeur manquante dans la prévision s’affiche « — », pas « 0 km/h » ni « soleil »', async () => {
  const r = await page.evaluate(() => {
    const d = aujourdhui(),
      time = [...Array(24).keys()].map(h => d + 'T' + String(h).padStart(2, '0') + ':00'),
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
    METEO = { t: Date.now(), d: [h, h, h] };
    const now = $('#tdWx') ? (afficherEcran('vToday'), afficherAujourdhui(), $('#tdWx').textContent) : '',
      actualiser = !!$('#tdWx #wxR'),
      heures = String(meteoHeuresHTML()),
      pret = texteFraicheur(Date.now(), 720, 'Prévision');
    METEO = null;
    return { now, actualiser, heures, pret };
  });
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

test('Aujourd’hui : la carte utile au moment de la journée s’ouvre d’elle-même', async () => {
  const ouvert = async date => {
    const { page: p } = await openApp(browser, server.url, { date });
    const r = await p.evaluate(() => {
      afficherEcran('vToday');
      return ['tdGo', 'tdDay', 'tdHome', 'tdWx'].filter(id => $('#' + id) && $('#' + id).open);
    });
    await p.close();
    return r;
  };
  assert.deepEqual(await ouvert('2027-03-22T10:30:00+01:00'), ['tdGo']); // en journée : aller quelque part
  assert.deepEqual(await ouvert('2027-03-22T15:40:00+01:00'), ['tdHome']); // l'après-midi : rentrer
  assert.deepEqual(await ouvert('2027-03-22T20:00:00+01:00'), ['tdWx']); // le soir : la météo de demain
  assert.deepEqual(await ouvert('2027-02-10T19:00:00+01:00'), []); // avant le séjour : rien d'imposé
});

test('trajet tout en navette en pleine journée : le trajet à skis est proposé à côté', async () => {
  const r = await page.evaluate(async () => {
    afficherEcran('vToday');
    const nb = REGLAGES.nobus,
      home = REGLAGES.home;
    REGLAGES.nobus = false;
    REGLAGES.home = 'valdaille';
    remplirLieux();
    $('#rFrom').value = 'home:';
    $('#rTo').value = 'v:lac';
    $('#rDep').value = '10:30';
    await calculerTrajet();
    const rapide = { ski: !!$('#rSki'), texte: $('#rOut .alt') ? $('#rOut .alt').textContent : '' };
    $('#rSki').click();
    await new Promise(res => setTimeout(res, 50));
    const aSkis = {
      retour: !!$('#rFast'),
      navette: [...document.querySelectorAll('#rOut .steps li')].some(li => /Navette|Train/.test(li.textContent)),
      reglage: REGLAGES.nobus
    };
    REGLAGES.nobus = nb;
    REGLAGES.home = home;
    return { rapide, aSkis };
  });
  assert.equal(r.rapide.ski, true);
  assert.match(r.rapide.texte, /À skis : \d/);
  assert.deepEqual(r.aSkis, { retour: true, navette: false, reglage: false });
});

test('trajet : pas de destination imposée, la dernière est retenue ; « Choisir sur la carte » est dans la liste', async () => {
  const { page: p } = await openApp(browser, server.url);
  const avant = await p.evaluate(async () => {
    afficherEcran('vToday');
    const vide = $('#rTo').value;
    await calculerTrajet();
    const msg = $('#rToErr').textContent,
      invalide = $('#rTo').getAttribute('aria-invalid'),
      focus = document.activeElement.id;
    $('#rTo').blur();
    $('#rTo').value = 'v:lac';
    await calculerTrajet();
    return { vide, msg, invalide, focus, apres: $('#rToErr').hidden && !$('#rTo').hasAttribute('aria-invalid') };
  });
  assert.equal(avant.vide, '');
  assert.match(avant.msg, /Choisissez où vous allez/);
  // l'erreur est attachée au champ, qui reçoit le focus ; elle disparaît dès que le trajet est calculé
  assert.deepEqual([avant.invalide, avant.focus, avant.apres], ['true', 'rTo', true]);
  // « Choisir sur la carte… » : passe sur la carte en mode choix, sans changer la sélection
  await p.focus('#rTo');
  await p.selectOption('#rTo', 'pick:');
  const choix = await p.evaluate(() => ({
    carte: $('#vMap').classList.contains('on'),
    aide: $('#pickhint').textContent,
    a: $('#rTo').value
  }));
  assert.deepEqual(choix, { carte: true, aide: "Touchez la carte pour choisir l'arrivée", a: 'v:lac' });
  await p.reload();
  await pret(p);
  assert.equal(await p.evaluate(() => $('#rTo').value), 'v:lac'); // retenue au lancement suivant
  await p.close();
});

test('fiche piste : « Y aller » en premier, au plus 4 boutons visibles, le reste sous « Plus… »', async () => {
  const r = await page.evaluate(() => {
    const p = PISTES.find(x => x.n);
    ecrireFiche(p.id);
    const vis = () =>
      [...document.querySelectorAll('#sheetBody button, #sheetBody summary')]
        .filter(b => b.checkVisibility())
        .map(b => b.textContent.trim());
    const avant = vis();
    $('#sheetBody .plus summary').click();
    $('#sheetBody [data-act=fav]').click(); // la fiche se redessine : « Plus… » reste ouvert
    const apres = { ouvert: !!$('#sheetBody .plus[open]'), fav: $('#sheetBody [data-act=fav]').textContent.trim() };
    $('#sheetBody [data-act=fav]').click();
    fermerFiche();
    return { avant, apres };
  });
  assert.equal(r.avant[0], 'Y aller');
  assert.equal(r.avant.length, 4);
  assert.equal(r.avant[3], 'Plus…');
  assert.deepEqual(r.apres, { ouvert: true, fav: '★ Favori' });
});

test('trajet : l’heure de départ suit l’heure (appli restée ouverte), sauf si on l’a choisie ; le soir, départ affiché', async () => {
  const r = await page.evaluate(async () => {
    afficherEcran('vToday');
    $('#rFrom').value = 'home:';
    $('#rTo').value = 'v:lac';
    // appli ouverte à 9:00 puis laissée 20 min en arrière-plan : l'heure posée au lancement est vieillie
    $('#rDep').value = '09:00';
    $('#rDep').dataset.at = Date.now() - 20 * 60000;
    $('#rDep').dataset.manual = '';
    await calculerTrajet();
    const auto = $('#rDep').value;
    // heure choisie à la main : gardée
    $('#rDep').value = '14:00';
    $('#rDep').dispatchEvent(new Event('input'));
    await calculerTrajet();
    const main = { dep: $('#rDep').value, aff: $('#rOut .res').textContent.replace(/\s+/g, ' ').trim() };
    $('#rNow').click();
    return { auto, main, now: heureTexte(minutesMaintenant()) };
  });
  assert.equal(r.auto, r.now);
  assert.equal(r.main.dep, '14:00');
  assert.match(r.main.aff, /^Départ à 14:00/);

  const { page: p } = await openApp(browser, server.url, { date: '2027-03-22T16:50:00+01:00' });
  const soir = await p.evaluate(async () => {
    afficherEcran('vToday');
    $('#rTo').value = 'v:lac';
    await calculerTrajet();
    return $('#rOut .res').textContent.replace(/\s+/g, ' ').trim();
  });
  await p.close();
  assert.match(soir, /^Départ à 09:00 \(demain matin\)/);
});

test('dernière descente : changer de rythme change sa durée (résultat gardé en mémoire par rythme)', async () => {
  const r = await page.evaluate(async () => {
    const G = await reseau(),
      pace = REGLAGES.pace,
      top = G.lift[REMONTEES.findIndex(l => l.n === 'Olympique')][1];
    REGLAGES.pace = 1;
    const a = retourSkis(G, top).R.t;
    REGLAGES.pace = 0.65;
    const b = retourSkis(G, top).R.t;
    REGLAGES.pace = pace;
    return { a, b };
  });
  assert.ok(r.b > r.a * 1.3, `rythme calme : ${r.b} s, rythme moyen : ${r.a} s`);
});

test('affichée dans le cadre d’un autre site, l’appli se masque et propose de s’ouvrir seule', async () => {
  const p = await browser.newPage();
  await p.setContent(`<iframe src="${server.url}" width="400" height="600"></iframe>`);
  const f = await (await p.waitForSelector('iframe')).contentFrame();
  await f.waitForSelector('#framed a');
  const r = await f.evaluate(() => ({
    cache: getComputedStyle(document.querySelector('header')).display,
    lien: document.querySelector('#framed a').target
  }));
  await p.close();
  assert.deepEqual(r, { cache: 'none', lien: '_top' });
});

test('alerte de retour : heures limites gardées en mémoire par lieu et réglages', async () => {
  const r = await page.evaluate(async () => {
    const G = await reseau(),
      src = noeudsProches(G, 1003, 906),
      dst = noeudsDuLieu(G, 'v:lac');
    departsMemo.m.clear();
    const t0 = performance.now(),
      a = dernierDepart(G, src, dst, 3),
      t1 = performance.now(),
      b = dernierDepart(G, src, dst, 3),
      t2 = performance.now();
    const n1 = departsMemo.m.size;
    const pace = REGLAGES.pace;
    REGLAGES.pace = pace === 1 ? 1.2 : 1;
    dernierDepart(G, src, dst, 3);
    REGLAGES.pace = pace;
    const n2 = departsMemo.m.size;
    return { same: JSON.stringify(a) === JSON.stringify(b), n1, n2, plusVite: t2 - t1 < (t1 - t0) / 3 };
  });
  assert.deepEqual(r, { same: true, n1: 1, n2: 2, plusVite: true });
});

test('restaurants : lien vers les avis, et prix indicatif seulement s’il est renseigné', async () => {
  const r = await page.evaluate(() => {
    const alt = POINTS.filter(o => o.t === 'resto' && !o.vil && o.n);
    const inconnus = Object.keys(PRIX_RESTOS).filter(k => !alt.some(o => cle(o.n) === k));
    const sansPrix = alt.filter(o => !(cle(o.n) in PRIX_RESTOS)).map(o => o.n);
    const valeurs = Object.values(PRIX_RESTOS).every(v => v === null || [1, 2, 3, 4].includes(v));
    const o = alt.find(x => x.n === 'Le Signal'),
      k = cle(o.n),
      avant = PRIX_RESTOS[k];
    PRIX_RESTOS[k] = null;
    ecrireFiche(o.id);
    const lien = $('#sheetBody a[href*="google.com/maps"]').href,
      prix0 = /Prix/.test($('#sheetBody').textContent);
    PRIX_RESTOS[k] = 2;
    ecrireFiche(o.id);
    const prix = $('#sheetBody .meta').textContent;
    PRIX_RESTOS[k] = avant;
    fermerFiche();
    return { inconnus, sansPrix, valeurs, lien, prix0, prix };
  });
  assert.deepEqual(r.inconnus, [], 'nom de PRIX_RESTOS introuvable dans les restaurants');
  assert.deepEqual(r.sansPrix, [], 'restaurant d’altitude absent de PRIX_RESTOS');
  assert.ok(r.valeurs);
  assert.match(
    r.lien,
    /^https:\/\/www\.google\.com\/maps\/search\/\?api=1&query=Le%20Signal%20Val%20d%27Is%C3%A8re%20restaurant$/
  );
  assert.equal(r.prix0, false);
  assert.match(r.prix, /Prix indicatif : €€ · 20 à 30 €/);
});

test('nouveautés : listées dans Séjour, annoncées une seule fois après une mise à jour', async () => {
  const { page: p } = await openApp(browser, server.url);
  const premier = await p.evaluate(() => ({
    vue: localStorage.getItem('tvi3.nouv'),
    annonce: document.getElementById('toast')?.textContent || '',
    dates: [...document.querySelectorAll('#nouvListe h4')].length,
    points: document.querySelectorAll('#nouvListe li').length
  }));
  // premier lancement : la dernière nouveauté est notée comme vue, sans annonce
  assert.equal(premier.vue, JSON.stringify(NOUVEAUTES_TEST[0].jour));
  assert.doesNotMatch(premier.annonce, /Nouveautés/);
  assert.equal(premier.dates, NOUVEAUTES_TEST.length);
  assert.equal(premier.points, NOUVEAUTES_TEST.flatMap(n => n.points).length);
  // le téléphone avait vu une version plus ancienne : annonce au démarrage, puis plus rien
  await p.evaluate(() => localStorage.setItem('tvi3.nouv', JSON.stringify('2000-01-01')));
  await p.reload();
  await pret(p);
  const apres = await p.evaluate(() => [
    document.getElementById('toast')?.textContent,
    localStorage.getItem('tvi3.nouv')
  ]);
  assert.match(apres[0], /Séjour › Nouveautés/);
  assert.equal(apres[1], JSON.stringify(NOUVEAUTES_TEST[0].jour));
  await p.reload();
  await pret(p);
  assert.doesNotMatch((await p.evaluate(() => document.getElementById('toast')?.textContent)) || '', /Nouveautés/);
  await p.close();
});
