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
  for (const v of ['vToday', 'vIt', 'vMe', 'vMap']) {
    await page.evaluate(v => go(v), v);
    assert.ok(await page.evaluate(v => document.getElementById(v).classList.contains('on'), v), v);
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
      okAt: !!dijkstra(G, src, dst, last, 3, false, true),
      okAfter: !!dijkstra(G, src, dst, last + 3, 3, false, true)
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
