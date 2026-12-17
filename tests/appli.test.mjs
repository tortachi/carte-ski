// Tests dans un vrai navigateur (Chromium via Playwright) : démarrage, calcul de trajet, réglages.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serve, openApp } from './aide.mjs';

let server, browser, page, errors;
before(async () => {
  server = await serve();
  browser = await chromium.launch();
  ({ page, errors } = await openApp(browser, server.url));
});
after(async () => {
  await browser?.close();
  server?.close();
});

test("l'appli démarre sans erreur et affiche la carte", async () => {
  assert.deepEqual(errors, []);
  const n = await page.evaluate(() => ({ pistes: document.querySelectorAll('#gP .piste').length, lifts: LI.length }));
  assert.ok(n.pistes > 250, `${n.pistes} pistes dessinées`);
  assert.ok(n.lifts > 50);
});

test('chaque onglet s’affiche sans erreur', async () => {
  for (const v of ['vToday', 'vMe', 'vMap']) {
    await page.evaluate(v => go(v), v);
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

test('réseau : réparations et jonctions du plan officiel appliquées', async () => {
  const r = await page.evaluate(async () => {
    const G = await graph();
    return { stitched: G.stitched, joins: G.joins, expected: PLAN_JOIN.length };
  });
  assert.ok(r.stitched > 0);
  assert.equal(r.joins, r.expected, 'une jonction du plan officiel n’a pas trouvé sa cible');
});

test('itinéraires « Idées de journées » : toutes les pistes citées existent', async () => {
  const miss = await page.evaluate(() =>
    IT.filter(it => itP(it).length !== it.p.length).map(
      it => `${it.id} : ${itP(it).length} pistes trouvées sur ${it.p.length}`
    )
  );
  assert.deepEqual(miss, []);
});

test('depuis le haut de chaque remontée, on peut rentrer dans chaque village (niveau noir, départ 9 h)', async () => {
  const fails = await page.evaluate(async () => {
    const G = await graph();
    const home = ST.home,
      out = [];
    for (const [v] of VILLAGES) {
      ST.home = v;
      LI.forEach((l, i) => {
        if (l.hide || l.t === 'Tapis' || !G.lift[i]) return;
        if (!dijkstra(G, [G.lift[i][1]], placeNodes(G, 'home:'), 540, 3)) out.push(`${l.n} → ${v}`);
      });
    }
    ST.home = home;
    return out;
  });
  assert.deepEqual(fails, []);
});

test('un niveau plus élevé ne rallonge jamais le trajet', async () => {
  const bad = await page.evaluate(async () => {
    const G = await graph(),
      dst = placeNodes(G, 'v:lac'),
      out = [];
    LI.forEach((l, i) => {
      if (l.hide || !G.lift[i]) return;
      const r = [1, 2, 3].map(lvl => dijkstra(G, [G.lift[i][1]], dst, 540, lvl));
      for (let k = 0; k < 2; k++)
        if (r[k] && (!r[k + 1] || r[k + 1].t > r[k].t + 1e-6)) out.push(`${l.n} niveau ${k + 1}`);
    });
    return out;
  });
  assert.deepEqual(bad, []);
});

test('trajet : durée cohérente avec le détail des étapes, et pistes du bon niveau', async () => {
  const r = await page.evaluate(async () => {
    const G = await graph();
    const R = dijkstra(G, placeNodes(G, 'v:val'), placeNodes(G, 'v:lac'), 540, 2);
    const S = summarize(G, R);
    const tooHard = R.path.filter(j => (G.ty[j] === 0 || G.ty[j] === 5) && rkP(PI[G.rf[j]]) > 2).length;
    return { t: R.t, sum: S.steps.reduce((a, s) => a + s.sec, 0), lifts: S.lifts, tooHard };
  });
  assert.ok(r.t > 20 * 60 && r.t < 3 * 3600, `durée ${r.t} s`);
  assert.ok(Math.abs(r.sum - r.t) < 1, `étapes ${r.sum} s pour ${r.t} s`);
  assert.ok(r.lifts >= 1);
  assert.equal(r.tooHard, 0, 'une piste noire empruntée au niveau rouge');
});

test('remontées fermées : aucune montée après l’heure de fermeture', async () => {
  const r = await page.evaluate(async () => {
    const G = await graph();
    const late = toMin(ST.close) + 1;
    const R = dijkstra(G, placeNodes(G, 'v:val'), placeNodes(G, 'v:lac'), late, 3);
    return R ? R.path.filter(j => G.ty[j] === 1).length : 0;
  });
  assert.equal(r, 0);
});

test('heure limite de retour : on peut encore partir à l’heure trouvée, plus 3 minutes après', async () => {
  const r = await page.evaluate(async () => {
    const G = await graph();
    const src = [G.lift[LI.findIndex(l => l.n === 'Grande Motte')][1]],
      dst = placeNodes(G, 'v:daille');
    const D = latestDep(G, src, dst, 3);
    const last = D.ski + 5; // latestDep garde 5 min de marge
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

test('point le plus proche : la grille donne le même résultat qu’un parcours complet', async () => {
  const bad = await page.evaluate(async () => {
    const G = await graph();
    const brute = (x, y) => {
      const c = [];
      for (let i = 0; i < G.N; i++) c.push([(G.X[2 * i] - x) ** 2 + (G.X[2 * i + 1] - y) ** 2, i]);
      c.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
      const lim = Math.max(c[0][0] * 4, 900);
      return {
        n: c[0][1],
        k: c
          .filter(v => v[0] <= lim)
          .slice(0, 10)
          .map(v => v[1])
      };
    };
    let seed = 1;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const out = [];
    for (let t = 0; t < 500; t++) {
      // points sur la carte, mais aussi en dehors (position GPS loin du domaine)
      const x = X0 - 500 + rnd() * (VW + 1000),
        y = Y0 - 500 + rnd() * (VH + 1000);
      const b = brute(x, y);
      if (near(G, x, y) !== b.n || nearK(G, x, y).join() !== b.k.join()) out.push([x, y]);
    }
    return out;
  });
  assert.deepEqual(bad, []);
});

test('réglages : les dates du séjour se changent et sont gardées', async () => {
  await page.evaluate(() => go('vMe'));
  await page.fill('#sFrom', '2027-02-27');
  await page.fill('#sTo', '2027-03-06');
  await page.locator('#sTo').dispatchEvent('change');
  const r = await page.evaluate(() => ({
    stay: { ...STAY },
    saved: JSON.parse(localStorage.getItem('tvi3.set')),
    label: document.getElementById('stayLbl').textContent,
    days: stayDays().length
  }));
  assert.deepEqual(r.stay, { from: '2027-02-27', to: '2027-03-06' });
  assert.equal(r.saved.from, '2027-02-27');
  assert.equal(r.label, 'Du 27 février au 6 mars.');
  assert.equal(r.days, 8);
  // un dernier jour avant le premier est refusé
  await page.fill('#sTo', '2027-02-01');
  await page.locator('#sTo').dispatchEvent('change');
  assert.equal(await page.evaluate(() => STAY.to), '2027-03-06');
  assert.deepEqual(errors, []);
});

test('sauvegarde : un fichier étranger est refusé, une vraie sauvegarde est reconnue', async () => {
  const r = await page.evaluate(async () => {
    const f = (o, n = 's.json') => new File([JSON.stringify(o)], n, { type: 'application/json' });
    await bkPick(f({ hello: 1 }));
    const refused = !document.getElementById('dlgBk').classList.contains('on');
    await bkPick(
      f({ app: 'carte-ski', v: 1, data: { 'tvi3.done': '["p:chardons"]', 'autre.cle': '1', 'tvi3.x<y': '1' } })
    );
    const opened = document.getElementById('dlgBk').classList.contains('on');
    const kept = Object.keys(bkPend || {});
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
    return { cut: cut(s, 40), bad: /[\uD800-\uDBFF]$/.test(cut(s, 40)) };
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
    bkPend = { 'tvi3.done': '["p:autre"]', 'tvi3.fav': '["p:x"]' };
    try {
      bkApply('replace');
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
    go('vMap');
    openSheet('p:chardons');
  });
  await page.goBack();
  await page.waitForTimeout(150);
  assert.equal(await page.evaluate(() => document.getElementById('sheet').classList.contains('on')), false);
  await page.evaluate(() => go('vToday'));
  await page.goBack();
  await page.waitForTimeout(150);
  assert.equal(await page.evaluate(() => document.getElementById('vMap').classList.contains('on')), true);
  assert.ok(page.url().startsWith('http://127.0.0.1'), 'toujours dans l’appli');
  assert.deepEqual(errors, []);
});

test('rappel de sauvegarde : affiché sans sauvegarde récente, masqué juste après un export', async () => {
  const r = await page.evaluate(() => {
    done.add('p:chardons');
    localStorage.removeItem('tvi3.bkT');
    const before = tdBackup() !== '';
    localStorage.setItem('tvi3.bkT', String(Date.now()));
    const after = tdBackup() !== '';
    done.delete('p:chardons');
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
    localStorage.setItem('tvi3.trk.2027-03-21', '[[36000,1,2,5]]');
    localStorage.setItem('tvi2.done', '["p:chardons"]');
    localStorage.setItem('tvi3.done', '["p:chardons"]');
    document.getElementById('reset').click();
  });
  await Promise.all([
    page.waitForEvent('load'),
    page.evaluate(() => document.querySelector('#fReset button[type=submit]').click())
  ]);
  await page.waitForFunction(() => typeof PI !== 'undefined' && PI.length);
  const r = await page.evaluate(() => ({
    keys: Object.keys(localStorage).filter(k => /doneAt|trk|tvi2/.test(k)),
    stored: localStorage.getItem('tvi3.done'),
    set: !!localStorage.getItem('tvi3.set'),
    done: done.size
  }));
  assert.deepEqual(r.keys, []);
  assert.ok(r.set, 'réglages gardés');
  assert.equal(r.done, 0);
  assert.equal(r.stored, '[]');
  assert.deepEqual(errors, []);
});

test('dates : un jour qui n’existe pas est refusé', async () => {
  const r = await page.evaluate(() =>
    ['2027-02-28', '2028-02-29', '2027-02-29', '2027-02-30', '2027-04-31', '2027-13-01', '27-03-01'].map(isDay)
  );
  assert.deepEqual(r, [true, true, false, false, false, false, false]);
});

test('fuseau horaire : un téléphone réglé sur New York affiche quand même l’heure de la station', async () => {
  const { page: p, errors: errs } = await openApp(browser, server.url, { timezoneId: 'America/New_York' });
  const r = await p.evaluate(() => ({
    now: nowMin(),
    today: todayStr(),
    tomorrow: tomorrowStr(),
    // 10:30 à Paris le 22 mars (heure d'hiver, UTC+1) et le 1er juillet (heure d'été, UTC+2)
    winter: new Date(parisTime('2027-03-22', 37800)).toISOString(),
    summer: new Date(parisTime('2027-07-01', 37800)).toISOString(),
    days: (() => {
      STAY.from = '2027-03-27';
      STAY.to = '2027-03-29'; // passage à l'heure d'été le 28 mars
      return stayDays();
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
    go('vMe');
    return {
      log: JSON.parse(localStorage.getItem('tvi3.err')).map(e => e.m),
      shown: !document.getElementById('sErr').hidden,
      items: document.querySelectorAll('#errList li').length,
      toast: document.getElementById('toast').textContent,
      exported: bkKeys().includes('tvi3.err')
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
    const [x, y] = centerOf(byId[LI[0].id]);
    const [lo, la] = unPRJ(x, y);
    localStorage.setItem(
      'tvi3.rdv',
      JSON.stringify({ id: 'mien', n: 'Mon rendez-vous', x, y, t: '15:00', d: '2027-03-23' })
    );
    return la.toFixed(5) + ',' + lo.toFixed(5);
  });
  const link = `${server.url}?pt=${ll}&n=Autre%20lieu&rdv=12:30&d=2027-03-22`;
  const openLink = async () => {
    await p.goto(link);
    await p.waitForSelector('#loading', { state: 'detached', timeout: 20000 });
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
  assert.equal(
    await p.evaluate(() => JSON.parse(localStorage.getItem('tvi3.pois')).filter(m => m.n === 'Autre lieu').length),
    0,
    'le lieu refusé n’est pas gardé dans « Mes points »'
  );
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
    const key = 'tvi3.trk.' + todayStr();
    localStorage.removeItem(key);
    REC = true;
    const pts = PI[0].s[0];
    const stored = () => JSON.parse(localStorage.getItem(key) || '[]').length;
    const seen = [];
    let n = 0;
    for (let i = 0; i + 1 < pts.length && n < 8; i += 2, n++) {
      const [lo, la] = unPRJ(pts[i] + n * 5, pts[i + 1] + n * 5);
      recPoint({ timestamp: Date.now(), coords: { latitude: la, longitude: lo, accuracy: 5 } });
      seen.push(stored());
    }
    const shown = trkLoad(todayStr()).length;
    window.dispatchEvent(new Event('pagehide')); // l'appli passe en arrière-plan ou se ferme
    const after = stored();
    REC = false;
    trkForget();
    localStorage.removeItem(key);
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
  await p.evaluate(() => go('vMe'));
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
  const toast = await p.evaluate(() => {
    toast('x');
    const t = document.getElementById('toast');
    return [t.getAttribute('role'), t.getAttribute('aria-live')];
  });
  assert.deepEqual(toast, ['status', 'polite']);
  await p.close();
  assert.deepEqual(errs, []);
});

test('place mémoire : affichée dans Séjour › Sauvegarde, en alerte au-delà de 80 %', async () => {
  const { page: p } = await openApp(browser, server.url);
  const r = await p.evaluate(() => {
    go('vMe');
    const normal = document.getElementById('bkMem').textContent;
    localStorage.setItem('tvi3.trk.2027-03-20', 'x'.repeat(4.2e6));
    bkMemShow();
    const full = document.getElementById('bkMem').textContent;
    localStorage.removeItem('tvi3.trk.2027-03-20');
    return { normal, full };
  });
  await p.close();
  assert.match(r.normal, /Mo sur environ 5 Mo \(\d+ %\)\.$/);
  assert.match(r.full, /Presque plein/);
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
    await p.waitForSelector('#loading', { state: 'detached', timeout: 20000 });
  };
  // enregistrement démarré, puis page rechargée (arrière-plan, manque de mémoire, mise à jour…)
  await p.evaluate(() => recStart());
  await reload();
  let s = await p.evaluate(() => ({ rec: REC, btn: $('#trkB').textContent, toast: $('#toast')?.textContent }));
  assert.equal(s.rec, true, 'enregistrement repris');
  assert.equal(s.btn, 'Arrêter');
  assert.match(s.toast, /repris/);
  // arrêté volontairement : pas de reprise
  await p.evaluate(() => recStop());
  await reload();
  assert.equal(await p.evaluate(() => REC), false);
  // enregistrement oublié la veille : on ne le reprend pas aujourd'hui
  await p.evaluate(() => localStorage.setItem('tvi3.rec', JSON.stringify('2027-03-21')));
  await reload();
  s = await p.evaluate(() => ({ rec: REC, flag: localStorage.getItem('tvi3.rec') }));
  assert.equal(s.rec, false);
  assert.equal(s.flag, '""');
  assert.equal(await p.evaluate(() => bkKeys().includes('tvi3.rec')), false, 'pas dans les sauvegardes');
  await p.close();
  assert.deepEqual(errs, []);
});

test('carte hors ligne : un réseau qui ne répond plus ne bloque pas le bouton', async () => {
  const { page: p, errors: errs } = await openApp(browser, server.url);
  await p.unroute(/^https?:\/\/(?!127\.0\.0\.1)/);
  await p.route(/data\.geopf\.fr/, () => {}); // aucune réponse, jamais
  const r = await p.evaluate(async () => {
    OFF_TIMEOUT = 300;
    const t = performance.now();
    await offDl(['66000/47000', '66001/47000', '66002/47000']);
    return { busy: offBusy, ms: performance.now() - t, toast: $('#toast').textContent };
  });
  await p.close();
  assert.equal(r.busy, false, 'bouton libéré');
  assert.ok(r.ms < 5000, `terminé en ${Math.round(r.ms)} ms`);
  assert.match(r.toast, /6 échecs/);
  assert.deepEqual(errs, []);
});

test('vue 3D : un double appui ne la crée qu’une fois, la fermeture libère tout', async () => {
  const { page: p, errors: errs } = await openApp(browser, server.url);
  const r = await p.evaluate(async () => {
    go('vMap');
    // une création de la vue 3D = un contexte WebGL demandé
    let made = 0;
    const real = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (t, ...a) {
      if (/webgl/.test(t)) made++;
      return real.call(this, t, ...a);
    };
    await Promise.all([open3d(), open3d()]);
    const ok1 = !!T3,
      scripts = document.querySelectorAll('script[src*="three"]').length,
      labels = document.querySelectorAll('#lab3d > *').length,
      cv1 = $('#c3d');
    close3d();
    const after = { t3: T3, labels: document.querySelectorAll('#lab3d > *').length, newCanvas: $('#c3d') !== cv1 };
    await open3d(); // rouvrir après fermeture
    const ok2 = !!T3 && $('#v3d').classList.contains('on');
    close3d();
    return { made, ok1, scripts, labels, after, ok2 };
  });
  await p.close();
  assert.equal(r.made, 2, 'une création par ouverture, pas deux pour un double appui');
  assert.ok(r.ok1 && r.ok2);
  assert.equal(r.scripts, 1, 'three.js chargé une seule fois');
  assert.ok(r.labels > 0);
  assert.deepEqual(r.after, { t3: null, labels: 0, newCanvas: true });
  assert.deepEqual(errs, []);
});

test('journal des erreurs : pas de boucle si l’affichage du journal plante', async () => {
  const { page: p } = await openApp(browser, server.url);
  const r = await p.evaluate(() => {
    let calls = 0;
    onErrLog(() => {
      calls++;
      throw new Error('affichage cassé');
    });
    logErr('première');
    return { calls, busy: errBusy, n: JSON.parse(localStorage.getItem('tvi3.err')).length };
  });
  await p.close();
  assert.deepEqual(r, { calls: 1, busy: false, n: 1 });
});

test('image du séjour : un échec est signalé au lieu de partager un fichier vide', async () => {
  const { page: p } = await openApp(browser, server.url);
  const r = await p.evaluate(async () => {
    // une journée de ski à résumer
    done.add(PI[0].id);
    DONEAT[PI[0].id] = todayStr();
    HTMLCanvasElement.prototype.toBlob = cb => cb(null);
    let shared = false;
    navigator.share = async () => (shared = true);
    navigator.canShare = () => true;
    await shareResume();
    return { shared, toast: $('#toast').textContent };
  });
  await p.close();
  assert.equal(r.shared, false);
  assert.match(r.toast, /n'a pas pu être créée/);
});

test('accessibilité : barre d’onglets en navigation, onglet courant annoncé', async () => {
  const r = await page.evaluate(() => {
    go('vToday');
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
    go('vToday');
    const n = q => document.querySelectorAll(q).length;
    return {
      aller: n('#tdGo'),
      mine: n('#tdDay'),
      // « Aller à… » est ouvert d'office pendant le séjour seulement (un test précédent a changé les dates)
      ouvert: $('#tdGo').open === (todayStr() >= STAY.from && todayStr() <= STAY.to),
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
    go('vToday');
    tdFromV = '';
    $('[data-tact=homego]').click();
    const sansDepart = /D'où partez-vous/.test($('#rOut').textContent);
    tdFromV = 'v:lac';
    $('[data-tact=homego]').click();
    return { sansDepart, de: $('#rFrom').value, a: $('#rTo').value, ouvert: $('#tdGo').open };
  });
  assert.deepEqual(r, { sansDepart: true, de: 'v:lac', a: 'home:', ouvert: true });
  await page.waitForFunction(() => !/Calcul…/.test($('#rOut').textContent));
  assert.match(await page.evaluate(() => $('#rOut').textContent), /arrivée/);
});

test('navettes : tracé le long des routes, arrêts traversés, option « sans navette »', async () => {
  const r = await page.evaluate(async () => {
    const G = await graph(),
      net = busNet(G),
      run = (a, b, dep) => {
        const R = dijkstra(G, placeNodes(G, a), placeNodes(G, b), dep, 3);
        return R && summarize(G, R).steps;
      };
    // Daille → Fornet : navette directe du réseau, qui passe par Val d'Isère
    const S = run('v:daille', 'v:fornet', 600),
      bus = S && S.find(s => s.kind === 'bus');
    ST.nobus = true;
    const S2 = run('v:daille', 'v:fornet', 600);
    const tr = run('v:1800', 'v:daille', 1000);
    ST.nobus = false;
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
    go('vToday');
    itMode('J');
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
    const G = await graph();
    ST.nobus = true;
    const R = dijkstra(G, placeNodes(G, 'v:valdaille'), placeNodes(G, 'v:lac'), 753, 2);
    ST.nobus = false;
    const S = summarize(G, R).steps;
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
    const st = { ...ST },
      day = { ...DAY, list: [...DAY.list] };
    Object.assign(ST, { lvl: 1, nobus: true, home: 'aqua' });
    Object.assign(DAY, { list: [PI.find(p => p.n === 'Aiguille Pers').id], from: 'home:', dep: '09:00', lunch: '' });
    renderDay();
    await optimizeDay();
    const a = $('#dOut').textContent;
    ST.nobus = false;
    const G = await graph(),
      top = PI.find(p => p.n === 'Aiguille Pers'),
      s = mainSeg(top);
    const b = whyNot(G, placeNodes(G, 'v:daille'), [nearOn(G, PI.indexOf(top), s[0], s[1])], 540, 1);
    Object.assign(ST, st);
    Object.assign(DAY, day);
    renderDay();
    return { a, b };
  });
  assert.match(r.a, /Aiguille Pers n'est pas accessible sans navette/);
  assert.doesNotMatch(r.a, /Fin vers|remontées fermées/);
  assert.ok(typeof r.b === 'string' && r.b.length > 0, r.b);
});

test('Séjour : une seule rangée de chiffres, suivi GPS masqué hors enregistrement', async () => {
  await page.evaluate(() => go('vMe'));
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
      go('vToday');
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
    done.add(PI[0].id);
    persist();
    return localStorage.getItem('tvi3.done');
  });
  // l'essai recharge l'appli : on attend la nouvelle page, pas l'ancienne
  await Promise.all([p.waitForEvent('load'), p.evaluate(() => simStart('2027-03-21', 960))]);
  await p.waitForSelector('#loading', { state: 'detached', timeout: 20000 });
  const pendant = await p.evaluate(() => {
    done.add(PI[1].id);
    persist();
    $('#trkB').click(); // pas d'enregistrement GPS pendant l'essai
    return { jour: todayStr(), heure: fmt(nowMin()), bandeau: !$('#simB').hidden, rec: REC };
  });
  assert.deepEqual(pendant, { jour: '2027-03-21', heure: '16:00', bandeau: true, rec: false });
  await Promise.all([p.waitForEvent('load'), p.evaluate(() => simStop(true))]);
  await p.waitForSelector('#loading', { state: 'detached', timeout: 20000 });
  const apres = await p.evaluate(() => ({
    jour: todayStr(),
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
    retAlert(14, 'Retour : partir avant 16:24');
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
  await p.waitForSelector('#loading', { state: 'detached', timeout: 20000 });
  const r = await p.evaluate(() => [ST.home, JSON.parse(localStorage.getItem('tvi3.set')).home]);
  assert.deepEqual(r, ['aqua', 'aqua']);
  await p.close();
});

test('survol 3D : suit l’itinéraire de la journée, s’arrête au doigt, rend la main', async () => {
  const { page: p, errors: errs } = await openApp(browser, server.url);
  const r = await p.evaluate(async () => {
    DAY.list = PI.filter(x => ['Coupe du Monde', 'Double M'].includes(x.n)).map(x => x.id);
    go('vIt');
    itMode('J');
    await optimizeDay();
    $('#dShow').click();
    const bouton = !$('#bannerFly').hidden;
    await open3d();
    const c0 = $('#c3d');
    T3.fly();
    await new Promise(f => setTimeout(f, 2500));
    const vol = $('#flybar').classList.contains('on') && $('#flyTxt').textContent.length > 0;
    const vitesses = [1, 2, 3].map(() => ($('#flyS').click(), $('#flyS').textContent)).join(' ');
    c0.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 1 }));
    const arret = !$('#flybar').classList.contains('on');
    close3d();
    $('#bannerX').click(); // itinéraire fermé : plus de bouton de survol en 3D
    await open3d();
    const sansItineraire = $('#fly3d').hidden;
    close3d();
    return { bouton, vol, vitesses, arret, sansItineraire };
  });
  await p.close();
  assert.deepEqual(r, { bouton: true, vol: true, vitesses: '×2 ×4 ×1', arret: true, sansItineraire: true });
  assert.deepEqual(errs, []);
});

test('3D : si l’appli s’est arrêtée net 3D ouverte, la 3D suivante est plus légère', async () => {
  const { page: p } = await openApp(browser, server.url);
  await p.evaluate(async () => {
    go('vMap');
    await open3d(); // ouverte : drapeau posé ; on « plante » en rechargeant sans fermer
  });
  assert.equal(await p.evaluate(() => localStorage.getItem('tvi3.q3run')), '1');
  // un arrêt brutal (mémoire saturée) ne prévient pas : le drapeau reste. Un rechargement normal l'efface,
  // donc on le remet juste avant le démarrage suivant pour simuler le plantage.
  await p.addInitScript(() => localStorage.setItem('tvi3.q3run', '1'));
  await p.reload();
  await p.waitForSelector('#loading', { state: 'detached', timeout: 20000 });
  const r = await p.evaluate(() => [load('tvi3.q3', ''), localStorage.getItem('tvi3.q3run')]);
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
      REC = true;
      await wakeOn();
      retour();
      retour();
      await new Promise(r => setTimeout(r, 20));
      pendant.push(actifs);
      REC = false;
      wakeOff();
    }
    return { pendant, apres: actifs };
  });
  assert.deepEqual(r, { pendant: [1, 1, 1], apres: 0 });
  await p.close();
});

test('météo : une valeur manquante dans la prévision s’affiche « — », pas « 0 km/h » ni « soleil »', async () => {
  const r = await page.evaluate(() => {
    const d = todayStr(),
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
    WX = { t: Date.now(), d: [h, h, h] };
    const now = $('#tdWx') ? (go('vToday'), renderToday(), $('#tdWx').textContent) : '',
      heures = String(wxHoursHTML());
    WX = null;
    return { now, heures };
  });
  assert.match(r.now, /rafales —/);
  assert.doesNotMatch(r.now, /0 km\/h/);
  assert.doesNotMatch(r.heures, /soleil|0 km\/h/);
  assert.match(r.heures, /—/);
});

test('SOS : position et piste proche affichées ; une position ancienne est signalée, SMS compris', async () => {
  const r = await page.evaluate(async () => {
    const p = PI.find(x => x.n && x.c === 'r'),
      [x, y] = [p.s[0][0], p.s[0][1]],
      lire = async t => {
        ME = { x, y, acc: 8, t };
        await renderSos();
        const o = $('#sosPos');
        return {
          piste: o.textContent.includes(p.n),
          alerte: !!o.querySelector('.warn'),
          sms: decodeURIComponent(o.querySelector('a[href^="sms:"]').getAttribute('href'))
        };
      };
    const frais = await lire(Date.now() - 20000),
      ancien = await lire(Date.now() - 5 * 60000);
    ME = null;
    drawMe();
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
      go('vToday');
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
    go('vToday');
    const nb = ST.nobus,
      home = ST.home;
    ST.nobus = false;
    ST.home = 'valdaille';
    fillPlaces();
    $('#rFrom').value = 'home:';
    $('#rTo').value = 'v:lac';
    $('#rDep').value = '10:30';
    await routeNow();
    const rapide = { ski: !!$('#rSki'), texte: $('#rOut .alt') ? $('#rOut .alt').textContent : '' };
    $('#rSki').click();
    await new Promise(res => setTimeout(res, 50));
    const aSkis = {
      retour: !!$('#rFast'),
      navette: [...document.querySelectorAll('#rOut .steps li')].some(li => /Navette|Train/.test(li.textContent)),
      reglage: ST.nobus
    };
    ST.nobus = nb;
    ST.home = home;
    return { rapide, aSkis };
  });
  assert.equal(r.rapide.ski, true);
  assert.match(r.rapide.texte, /À skis : \d/);
  assert.deepEqual(r.aSkis, { retour: true, navette: false, reglage: false });
});

test('trajet : pas de destination imposée, la dernière est retenue ; « Choisir sur la carte » est dans la liste', async () => {
  const { page: p } = await openApp(browser, server.url);
  const avant = await p.evaluate(async () => {
    go('vToday');
    const vide = $('#rTo').value;
    await routeNow();
    const msg = $('#rOut').textContent;
    $('#rTo').value = 'v:lac';
    await routeNow();
    return { vide, msg };
  });
  assert.equal(avant.vide, '');
  assert.match(avant.msg, /Choisissez où vous allez/);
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
  await p.waitForSelector('#loading', { state: 'detached', timeout: 20000 });
  assert.equal(await p.evaluate(() => $('#rTo').value), 'v:lac'); // retenue au lancement suivant
  await p.close();
});

test('fiche piste : « Y aller » en premier, au plus 4 boutons visibles, le reste sous « Plus… »', async () => {
  const r = await page.evaluate(() => {
    const p = PI.find(x => x.n);
    openSheet(p.id);
    const vis = () =>
      [...document.querySelectorAll('#sheetBody button, #sheetBody summary')]
        .filter(b => b.checkVisibility())
        .map(b => b.textContent.trim());
    const avant = vis();
    $('#sheetBody .plus summary').click();
    $('#sheetBody [data-act=fav]').click(); // la fiche se redessine : « Plus… » reste ouvert
    const apres = { ouvert: !!$('#sheetBody .plus[open]'), fav: $('#sheetBody [data-act=fav]').textContent.trim() };
    $('#sheetBody [data-act=fav]').click();
    closeSheet();
    return { avant, apres };
  });
  assert.equal(r.avant[0], 'Y aller');
  assert.equal(r.avant.length, 4);
  assert.equal(r.avant[3], 'Plus…');
  assert.deepEqual(r.apres, { ouvert: true, fav: '★ Favori' });
});

test('trajet : l’heure de départ suit l’heure (appli restée ouverte), sauf si on l’a choisie ; le soir, départ affiché', async () => {
  const r = await page.evaluate(async () => {
    go('vToday');
    $('#rFrom').value = 'home:';
    $('#rTo').value = 'v:lac';
    // appli ouverte à 9:00 puis laissée 20 min en arrière-plan : l'heure posée au lancement est vieillie
    $('#rDep').value = '09:00';
    $('#rDep').dataset.at = Date.now() - 20 * 60000;
    $('#rDep').dataset.manual = '';
    await routeNow();
    const auto = $('#rDep').value;
    // heure choisie à la main : gardée
    $('#rDep').value = '14:00';
    $('#rDep').dispatchEvent(new Event('input'));
    await routeNow();
    const main = { dep: $('#rDep').value, aff: $('#rOut .res').textContent.replace(/\s+/g, ' ').trim() };
    $('#rNow').click();
    return { auto, main, now: fmt(nowMin()) };
  });
  assert.equal(r.auto, r.now);
  assert.equal(r.main.dep, '14:00');
  assert.match(r.main.aff, /^Départ à 14:00/);

  const { page: p } = await openApp(browser, server.url, { date: '2027-03-22T16:50:00+01:00' });
  const soir = await p.evaluate(async () => {
    go('vToday');
    $('#rTo').value = 'v:lac';
    await routeNow();
    return $('#rOut .res').textContent.replace(/\s+/g, ' ').trim();
  });
  await p.close();
  assert.match(soir, /^Départ à 09:00 \(demain matin\)/);
});

test('dernière descente : changer de rythme change sa durée (résultat gardé en mémoire par rythme)', async () => {
  const r = await page.evaluate(async () => {
    const G = await graph(),
      pace = ST.pace,
      top = G.lift[LI.findIndex(l => l.n === 'Olympique')][1];
    ST.pace = 1;
    const a = skiHome(G, top).R.t;
    ST.pace = 0.65;
    const b = skiHome(G, top).R.t;
    ST.pace = pace;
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
    const G = await graph(),
      src = nearK(G, 1003, 906),
      dst = placeNodes(G, 'v:lac');
    depMemo.m.clear();
    const t0 = performance.now(),
      a = latestDep(G, src, dst, 3),
      t1 = performance.now(),
      b = latestDep(G, src, dst, 3),
      t2 = performance.now();
    const n1 = depMemo.m.size;
    const pace = ST.pace;
    ST.pace = pace === 1 ? 1.2 : 1;
    latestDep(G, src, dst, 3);
    ST.pace = pace;
    const n2 = depMemo.m.size;
    return { same: JSON.stringify(a) === JSON.stringify(b), n1, n2, plusVite: t2 - t1 < (t1 - t0) / 3 };
  });
  assert.deepEqual(r, { same: true, n1: 1, n2: 2, plusVite: true });
});

test('restaurants : lien vers les avis, et prix indicatif seulement s’il est renseigné', async () => {
  const r = await page.evaluate(() => {
    const alt = PO.filter(o => o.t === 'resto' && !o.vil && o.n);
    const inconnus = Object.keys(RESTO_PRIX).filter(k => !alt.some(o => key(o.n) === k));
    const sansPrix = alt.filter(o => !(key(o.n) in RESTO_PRIX)).map(o => o.n);
    const valeurs = Object.values(RESTO_PRIX).every(v => v === null || [1, 2, 3, 4].includes(v));
    const o = alt.find(x => x.n === 'Le Signal'),
      k = key(o.n),
      avant = RESTO_PRIX[k];
    RESTO_PRIX[k] = null;
    openSheet(o.id);
    const lien = $('#sheetBody a[href*="google.com/maps"]').href,
      prix0 = /Prix/.test($('#sheetBody').textContent);
    RESTO_PRIX[k] = 2;
    openSheet(o.id);
    const prix = $('#sheetBody .meta').textContent;
    RESTO_PRIX[k] = avant;
    closeSheet();
    return { inconnus, sansPrix, valeurs, lien, prix0, prix };
  });
  assert.deepEqual(r.inconnus, [], 'nom de RESTO_PRIX introuvable dans les restaurants');
  assert.deepEqual(r.sansPrix, [], 'restaurant d’altitude absent de RESTO_PRIX');
  assert.ok(r.valeurs);
  assert.match(
    r.lien,
    /^https:\/\/www\.google\.com\/maps\/search\/\?api=1&query=Le%20Signal%20Val%20d%27Is%C3%A8re%20restaurant$/
  );
  assert.equal(r.prix0, false);
  assert.match(r.prix, /Prix indicatif : €€ · 20 à 30 €/);
});

test('mémoire pleine : une modification non enregistrée est signalée', async () => {
  const { page: p } = await openApp(browser, server.url);
  const r = await p.evaluate(() => {
    // remplir le stockage, comme le font des semaines de traces GPS
    const bloc = 'x'.repeat(256 * 1024);
    try {
      for (let i = 0; i < 100; i++) localStorage.setItem('tvi3.trk.remplissage' + i, bloc);
    } catch (e) {}
    try {
      for (let i = 0; i < 2000; i++) localStorage.setItem('tvi3.trk.reste' + i, 'x'.repeat(1024));
    } catch (e) {}
    // un point ajouté (plus gros que la place restante) : son enregistrement échoue
    mine.push({ id: 'plein', n: 'Point', nt: 'x'.repeat(8000), t: 'vue', x: 0, y: 0, own: 1 });
    persist();
    return $('#toast')?.textContent || '';
  });
  await p.close();
  assert.match(r, /Mémoire du téléphone pleine/);
});

test('carte hors ligne : aucune tuile ne manque le long des remontées et des longs tronçons', async () => {
  const r = await page.evaluate(() => {
    const T = new Set(offTiles());
    const miss = [];
    const tile = (x, y) => lo2t(x / KX + 6.85, 17) + '/' + la2t(45.53 - y / KY, 17);
    const check = (s, n) => {
      for (let i = 2; i < s.length; i += 2)
        for (let f = 0; f <= 1; f += 0.05) {
          const k = tile(s[i - 2] + (s[i] - s[i - 2]) * f, s[i - 1] + (s[i + 1] - s[i - 1]) * f);
          if (!T.has(k)) miss.push(n);
        }
    };
    LI.forEach(l => check(l.s, l.n));
    PI.forEach(p => p.s.forEach(s => check(s, p.n || p.id)));
    return { n: T.size, miss: [...new Set(miss)].slice(0, 5) };
  });
  assert.deepEqual(r.miss, [], 'tuiles manquantes le long de : ' + r.miss.join(', '));
  assert.ok(r.n > 900, `${r.n} tuiles`);
});

test('distances : 999,6 m s’écrit « 1,0 km », pas « 1000 m »', async () => {
  assert.deepEqual(await page.evaluate(() => [km(994), km(999.6), km(1500)]), ['990 m', '1,0 km', '1,5 km']);
});

test('ajout d’un point : fermer la boîte sans valider quitte le mode ajout', async () => {
  const r = await page.evaluate(async () => {
    go('vMap');
    document.getElementById('addBtn').click();
    const on = addMode;
    document.getElementById('dlgAdd').classList.add('on');
    document.getElementById('pCancel').click();
    await new Promise(r => setTimeout(r, 0)); // l'observateur de la boîte réagit après coup
    return { on, after: addMode, lbl: document.getElementById('addBtn').textContent };
  });
  assert.deepEqual(r, { on: true, after: false, lbl: '+ Mon point' });
});

/* ----- État des pistes du jour (bulletin Lumiplan, js/16-etat-pistes.js) ----- */
// faux bulletin du jour (l'horloge des tests est le 22 mars 2027, 10 h 30) : el = [k, ids, état, horaires]
const etatDe = (el, jour = '2027-03-22') => ({
  t: jour + 'T07:00:00.000Z',
  src: 'test',
  st: { vdi: { maj: jour + 'T08:00', neige: [] }, tig: { maj: jour + 'T08:00', neige: [] } },
  el: el.map(([k, ids, st, h]) => ({ s: 'vdi', n: ids.join(), k, st, ...(h ? { h } : {}), ids })),
  manque: []
});
// remontées d'un trajet Val d'Isère → Tignes le Lac au niveau rouge, départ 11:00
const trajetVL = () =>
  page.evaluate(async () => {
    const G = await graph(),
      R = dijkstra(G, placeNodes(G, 'v:val'), placeNodes(G, 'v:lac'), 660, 2);
    return R && { t: R.t, lifts: [...new Set(R.path.filter(j => G.ty[j] === 1).map(j => LI[G.rf[j]].id))] };
  });

test('état des pistes : une remontée fermée aujourd’hui est évitée', async () => {
  const avant = await trajetVL();
  assert.ok(avant.lifts.length >= 1);
  const ferme = avant.lifts[0];
  await page.evaluate(e => setEP(e), etatDe([['l', [ferme], 'f']]));
  const apres = await trajetVL();
  // l'état d'un autre jour ne compte pas
  await page.evaluate(e => setEP(e), etatDe([['l', [ferme], 'f']], '2027-03-21'));
  const hier = await trajetVL();
  await page.evaluate(() => setEP(null));
  assert.ok(!apres || !apres.lifts.includes(ferme), `${ferme} fermée mais empruntée`);
  assert.deepEqual(hier, avant);
});

test('état des pistes : horaires du bulletin, et ouverte ou prévue = permise', async () => {
  const avant = await trajetVL();
  const L = avant.lifts[0];
  const essai = async (st, h) => {
    await page.evaluate(e => setEP(e), etatDe([['l', [L], st, h]]));
    const r = await trajetVL();
    await page.evaluate(() => setEP(null));
    return r;
  };
  assert.deepEqual(await essai('o', ['08:30', '17:00']), avant);
  assert.deepEqual(await essai('p'), avant);
  // fermée depuis 10:00 au bulletin : à 11:00 on ne la prend plus
  const r = await essai('o', ['08:30', '10:00']);
  assert.ok(!r || !r.lifts.includes(L), `${L} prise après son heure de fermeture du bulletin`);
  // ouvre à 13:00 : soit on l'attend (arrivée après 13:00), soit on passe ailleurs
  const r2 = await essai('r', ['13:00', '16:30']);
  assert.ok(!r2.lifts.includes(L) || 660 + r2.t / 60 > 780, 'remontée prise avant son ouverture');
});

test('état des pistes : piste fermée évitée, et échec expliqué', async () => {
  const r = await page.evaluate(async e => {
    const G = await graph(),
      src = placeNodes(G, 'v:val'),
      dst = placeNodes(G, 'v:lac'),
      R = dijkstra(G, src, dst, 660, 2);
    const pistes = [...new Set(R.path.filter(j => G.ty[j] === 0).map(j => PI[G.rf[j]].id))];
    const p = pistes.find(id => PI.find(x => x.id === id).n);
    setEP({ ...e, el: [{ s: 'vdi', n: 'x', k: 'p', st: 'f', ids: [p] }] });
    const R2 = dijkstra(G, src, dst, 660, 2);
    const prise = !!R2 && R2.path.some(j => G.ty[j] === 0 && PI[G.rf[j]].id === p);
    const dbg = {
      p,
      i: PI.findIndex(x => x.id === p),
      E: etatJour() && etatJour().piste[PI.findIndex(x => x.id === p)],
      n: nowMin()
    };
    // toutes remontées fermées, sans navette ni train : aucun trajet, et l'explication cite le bulletin
    const sans = { noBus: true, noTrain: true };
    setEP({ ...e, el: LI.map(l => ({ s: 'vdi', n: l.n, k: 'l', st: 'f', ids: [l.id] })) });
    const R3 = dijkstra(G, src, dst, 660, 2, sans),
      pq = whyNot(G, src, dst, 660, 2, sans);
    setEP(null);
    return { prise, R3: !!R3, pq };
  }, etatDe([]));
  assert.equal(r.prise, false, 'piste fermée empruntée');
  assert.equal(r.R3, false);
  assert.match(r.pq, /ouvertes aujourd'hui.*fermé : .*bulletin des pistes de 08:00/);
});

test('état des pistes : la fiche et le résultat du trajet le disent', async () => {
  const r = await page.evaluate(async () => {
    const l = LI.find(x => x.n && !x.hide && x.t !== 'Tapis');
    setEP({
      t: 'x',
      st: { vdi: { maj: '2027-03-22T08:40', neige: [] } },
      el: [{ s: 'vdi', n: l.n, k: 'l', st: 'o', h: ['09:00', '16:30'], ids: [l.id] }]
    });
    go('vMap');
    openSheet(l.id);
    const fiche = $('.etatp').textContent.replace(/\s+/g, ' ').trim();
    closeSheet();
    go('vToday');
    itMode('A');
    fillPlaces();
    $('#rFrom').value = 'v:val';
    $('#rTo').value = 'v:lac';
    setDep(660);
    await routeNow();
    const res = $('#rOut').textContent.replace(/\s+/g, ' ');
    setEP(null);
    return { fiche, res: /bulletin des pistes de 08:40/.test(res) };
  });
  assert.equal(r.fiche, "Aujourd'hui : ouverte · 09:00 – 16:30 (bulletin des pistes de 08:40)");
  assert.equal(r.res, true);
  assert.deepEqual(errors, []);
});

test('état des pistes : téléchargé, gardé, et ignoré le soir (on prépare demain)', async () => {
  const { page: p, errors: errs } = await openApp(browser, server.url);
  const fichier = etatDe([['l', ['l:daille'], 'f']]);
  await p.route(/raw\.githubusercontent\.com/, r => r.fulfill({ json: fichier }));
  const r = await p.evaluate(async () => {
    await etatFetch(true);
    return { t: EP && EP.t, garde: JSON.parse(localStorage.getItem('tvi3.etatp')).t, actif: !!etatJour() };
  });
  await p.close();
  assert.deepEqual(r, { t: fichier.t, garde: fichier.t, actif: true });
  assert.deepEqual(errs, []);
  const { page: soir } = await openApp(browser, server.url, { date: '2027-03-22T19:30:00+01:00' });
  const s = await soir.evaluate(e => {
    setEP(e);
    return { actif: !!etatJour(), fiche: etatFiche(LI.find(l => l.id === 'l:daille')) };
  }, fichier);
  await soir.close();
  assert.deepEqual(s, { actif: false, fiche: null });
});
