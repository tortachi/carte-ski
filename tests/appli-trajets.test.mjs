// Dans un vrai navigateur (Chromium ou WebKit, voir tests/aide.mjs) : calcul de trajet, heure limite de retour, navettes, « Ma journée ».
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { browser, openApp, page, preparer, pret, server } from './aide.mjs';

preparer({ avecPage: true });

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

test('heure limite : un retour en navette n’est jamais annoncé « à skis, sans remontée »', async () => {
  const r = await page.evaluate(async () => {
    const G = await reseau(),
      close = REGLAGES.close,
      link = REGLAGES.link,
      noms = VILLAGES.map(v => v[0]),
      faux = [],
      duree = [];
    const roule = R => R.path.some(j => [1, 3, 4, 6].includes(G.ty[j]));
    const limites = {};
    let libres = 0;
    for (const h of ['15:00', '16:00', '16:30', '16:45', '17:30']) {
      REGLAGES.close = h;
      for (const de of [...noms.map(n => 'v:' + n), ...G.lift.map((L, i) => L && 'lt:' + i).filter(Boolean)])
        for (const a of ['fornet', 'val', 'lac']) {
          const src = noeudsDuLieu(G, de, true),
            dst = noeudsDuLieu(G, 'v:' + a);
          if (src.some(s => dst.includes(s))) continue;
          const D = dernierDepart(G, src, dst, 2);
          if (h === '16:30' && de === 'v:val' && a === 'fornet') limites.val = D;
          if (!D || !D.free) continue;
          libres++;
          // 20:00 : plus rien ne roule ; sans navette, le trajet doit exister et durer ce qui est annoncé
          const R = dijkstra(G, src, dst, 1200, 2, { noBus: true });
          if (!R || roule(R)) faux.push([h, de, a]);
          else if (Math.abs(R.t - D.skiT) > 1) duree.push([h, de, a]);
        }
    }
    REGLAGES.close = close;
    REGLAGES.link = link;
    return { faux, duree, libres, val: limites.val };
  });
  assert.deepEqual(r.faux, []);
  assert.deepEqual(r.duree, []);
  assert.ok(r.libres > 0, 'de vrais retours à skis restent reconnus');
  assert.equal(r.val.free, false);
  assert.ok(r.val.ski > 1120 && r.val.ski <= 1140, `dernière navette vers 19:00, trouvé ${r.val.ski}`);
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

test('alerte de retour : heures limites gardées en mémoire par lieu et réglages', async () => {
  const r = await page.evaluate(async () => {
    const G = await reseau(),
      src = noeudsProches(G, 1003, 906),
      dst = noeudsDuLieu(G, 'v:lac');
    departsMemo.m.clear();
    const a = dernierDepart(G, src, dst, 3),
      garde = [...departsMemo.m.values()][0],
      b = dernierDepart(G, src, dst, 3),
      // un second calcul aurait remplacé l'objet gardé ; sans chronomètre, le résultat ne dépend pas de la machine
      reutilise = [...departsMemo.m.values()][0] === garde;
    const n1 = departsMemo.m.size;
    const pace = REGLAGES.pace;
    REGLAGES.pace = pace === 1 ? 1.2 : 1;
    dernierDepart(G, src, dst, 3);
    REGLAGES.pace = pace;
    const n2 = departsMemo.m.size;
    return { same: JSON.stringify(a) === JSON.stringify(b), n1, n2, reutilise };
  });
  assert.deepEqual(r, { same: true, n1: 1, n2: 2, reutilise: true });
});

test('heure limite : recalculée quand le mode change (ski, à pied)', async () => {
  const r = await page.evaluate(async () => {
    const G = await reseau(),
      src = [G.lift[REMONTEES.findIndex(l => /Boisses/.test(l.n))][0]],
      dst = noeudsDuLieu(G, 'v:valdaille'),
      mode = REGLAGES.mode,
      lire = m => ((REGLAGES.mode = m), JSON.stringify(dernierDepart(G, src, dst, 2)));
    const ski = lire('ski'),
      pieton = lire('pieton');
    departsMemo.m.clear();
    const seul = lire('pieton');
    REGLAGES.mode = mode;
    return { ski, pieton, seul };
  });
  assert.equal(r.pieton, r.seul);
  assert.notEqual(r.ski, r.pieton);
});

test('le soir : le trajet de demain matin ignore les fermetures de ce soir', async () => {
  const { page: p, errors: errs } = await openApp(browser, server.url, { date: '2027-03-22T17:10:00+01:00' });
  const r = await p.evaluate(async () => {
    const remontees = Object.fromEntries(REMONTEES.map(l => [l.id, { e: 'f' }]));
    enregistrerEtatPublie({ v: 1, genere: new Date().toISOString(), sources: { tignes: { ok: true } }, remontees });
    $('#rFrom').value = 'v:lac';
    REGLAGES.home = 'valdaille';
    $('#rTo').value = 'home:';
    changerDepart(540);
    await calculerTrajet();
    const demain = $('#rOut').textContent;
    changerDepart(1031);
    await calculerTrajet();
    const soir = $('#rOut').textContent;
    // remontée fermée pour la période : encore fermée demain
    remontees[REMONTEES[0].id] = { e: 'x' };
    enregistrerEtatPublie({ v: 1, genere: new Date().toISOString(), sources: { tignes: { ok: true } }, remontees });
    const m = masqueDemain();
    return { demain, soir, fermees: m.fermee.reduce((a, b) => a + b, 0) };
  });
  assert.match(r.demain, /demain matin/);
  assert.match(r.demain, /Demain : heures habituelles/);
  assert.doesNotMatch(r.demain, /Plus de liaison/);
  assert.doesNotMatch(r.soir, /demain matin/);
  assert.equal(r.fermees, 1);
  await p.close();
  assert.deepEqual(errs, []);
});

test('après la fermeture : le trajet du soir même en navette et train est proposé avant celui de demain', async () => {
  const soiree = async heure => {
    const { page: p, errors } = await openApp(browser, server.url, { date: `2027-03-16T${heure}:00+01:00` });
    const r = await p.evaluate(async () => {
      const lire = () => $('#rOut').textContent.replace(/\s+/g, ' ');
      afficherEcran('vToday');
      $('#rFrom').value = 'v:lac';
      $('#rTo').value = 'v:val';
      await calculerTrajet();
      const premier = lire();
      const b = $('#rSoir');
      if (!b) return { premier };
      b.click();
      for (let i = 0; i < 100 && ($('#rSoir') || !$('#rOut .res')); i++) await new Promise(f => setTimeout(f, 20));
      return { premier, soir: lire(), pistes: dernierTrajet.S.ski, remontees: dernierTrajet.S.lifts };
    });
    await p.close();
    assert.deepEqual(errors, []);
    return r;
  };
  const [ouvert, ferme, nuit] = await Promise.all(['15:00', '17:30', '20:00'].map(soiree));
  assert.doesNotMatch(ouvert.premier, /ce soir/i);
  assert.match(ferme.premier, /^ ?Partir ce soir : .*demain matin/);
  assert.match(ferme.soir, /Train violet.*départ 18:30/);
  assert.doesNotMatch(ferme.soir, /demain/);
  assert.equal(ferme.remontees, 0);
  assert.match(nuit.premier, /ne connaît plus de navette/);
  assert.equal(nuit.soir, undefined);
});

test('trajet du soir : « sansPiste » écarte toutes les pistes (dameuses), même en descente', async () => {
  const { page: p, errors } = await openApp(browser, server.url, { date: '2027-03-16T18:00:00+01:00' });
  const r = await p.evaluate(async () => {
    const G = await reseau();
    // une portion de piste : du nœud u vers son voisin
    const u = G.off.findIndex((_, n) => n < G.N && G.ty[G.off[n]] === 0 && G.off[n + 1] > G.off[n]),
      v = G.to[G.off[u]];
    const pistes = sansPiste => {
      const R = dijkstra(G, [u], [v], 1080, 3, { noBus: false, sansPiste });
      return !!R && R.path.some(j => G.ty[j] === 0 || G.ty[j] === 5);
    };
    return { normal: pistes(false), soir: pistes(true) };
  });
  await p.close();
  assert.deepEqual(r, { normal: true, soir: false });
  assert.deepEqual(errors, []);
});

test('navettes du soir : vrais horaires, semaine et week-end, après minuit et dernier départ', async () => {
  const soir = async (date, de, a) => {
    const { page: p, errors } = await openApp(browser, server.url, { date: `2027-03-${date}:00+01:00` });
    const r = await p.evaluate(
      async ([x, y]) => {
        const net = e => e.textContent.replace(/\s+/g, ' ').trim();
        afficherEcran('vToday');
        $('#rFrom').value = x;
        $('#rTo').value = y;
        await calculerTrajet();
        const propose = net($('#rOut')).slice(0, 60);
        if (!$('#rSoir')) return { propose };
        await calculerTrajet({ soir: true });
        const etapes = [...document.querySelectorAll('#rOut .steps li')];
        // la durée d'une étape garde sa place, même avec un long texte
        const deborde = etapes.some(l => l.lastElementChild.scrollWidth > l.lastElementChild.clientWidth + 1);
        return { propose, deborde, etapes: etapes.map(net) };
      },
      [de, a]
    );
    await p.close();
    assert.deepEqual(errors, []);
    return r;
  };
  const [semaine, weekend, nuit, continu, fini] = await Promise.all([
    soir('16T22:10', 'v:lavachet', 'v:claret'),
    soir('20T22:10', 'v:lavachet', 'v:claret'),
    soir('17T00:30', 'v:claret', 'v:1800'), // nuit du mardi au mercredi
    soir('16T19:50', 'v:claret', 'v:lac'), // service continu : pas d'heure inventée
    soir('17T03:10', 'v:val', 'v:daille')
  ]);
  assert.match(semaine.etapes.join(), /Le Lavachet → Val Claret \(via Tignes Le Lac\), départ 22:15/);
  assert.equal(semaine.deborde, false);
  assert.match(weekend.etapes.join(), /départ 22:30/);
  assert.match(nuit.propose, /^Partir maintenant/);
  assert.equal(nuit.etapes.length, 2);
  assert.match(nuit.etapes[1], /Tignes Le Lac → Tignes 1800, départ 02:00 \(le dernier de la nuit\)/);
  assert.doesNotMatch(continu.etapes.join(), /départ/);
  assert.match(fini.propose, /^Cette nuit : l’appli ne connaît plus de navette/);
});
