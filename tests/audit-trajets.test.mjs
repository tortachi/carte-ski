// Audit des trajets : beaucoup de départs, d'arrivées et d'heures, et des règles qui doivent toujours être vraies.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { browser, openApp, preparer, server } from './aide.mjs';

preparer();

test('tous les trajets : étapes nommées qui font le total, et partir plus tard ne fait jamais arriver plus tôt', async () => {
  const auditer = async heure => {
    const { page: p, errors } = await openApp(browser, server.url, {
      date: `2027-03-16T${heure}:00+01:00`,
      serviceWorkers: 'block'
    });
    const r = await p.evaluate(async h => {
      const importer = f => import(new URL('js/' + f, document.baseURI).href),
        { resumerTrajet } = await importer('trajet/etapes.js'),
        G = await reseau(),
        depart = Number(h.slice(0, 2)) * 60 + Number(h.slice(3)),
        defauts = new Set();
      const lieux = [
        ...['lac', 'claret', 'lavachet', '1800', 'brev', 'val', 'daille', 'fornet'].map(v => ['v:' + v, v]),
        ...REMONTEES.flatMap((l, i) => (i % 9 === 0 && !l.hide && G.lift[i] ? [['lt:' + i, l.n]] : [])),
        ...POINTS.filter((o, i) => i % 31 === 0).map(o => ['o:' + o.id, o.n || o.id])
      ];
      let nb = 0;
      for (const mode of ['ski', 'pieton']) {
        REGLAGES.mode = mode;
        for (const [de, nomDe] of lieux)
          for (const [a, nomA] of lieux) {
            const src = noeudsDuLieu(G, de, true),
              dst = noeudsDuLieu(G, a);
            if (de === a || !src.length || !dst.length) continue;
            const R = dijkstra(G, src, dst, depart, 3),
              nom = `${mode} ${nomDe} → ${nomA}`;
            if (!R) continue;
            nb++;
            const S = resumerTrajet(G, R),
              somme = S.steps.reduce((t, s) => t + s.sec, 0);
            // une marche de moins d'une minute, au départ et à l'arrivée, n'a pas d'étape
            if (Math.abs(somme - R.t) > 125)
              defauts.add(`${nom} : étapes ${Math.round(somme)} s, trajet ${Math.round(R.t)} s`);
            if (S.steps.some(s => !s.lab || /undefined|null|NaN/.test(s.lab))) defauts.add(nom + ' : étape sans nom');
            if (S.steps.length > 1 && S.steps.some(s => s.kind === 'p' && s.sec < 10))
              defauts.add(nom + ' : piste de quelques secondes');
            if (mode === 'pieton' && R.path.some(j => G.ty[j] === 0)) defauts.add(nom + ' : piste à pied');
            const R2 = dijkstra(G, src, dst, depart + 7, 3);
            if (R2 && 7 * 60 + R2.t < R.t - 60) defauts.add(nom + ' : partir 7 min plus tard fait arriver plus tôt');
          }
      }
      return { nb, defauts: [...defauts].slice(0, 10) };
    }, heure);
    await p.close();
    assert.deepEqual(errors, []);
    assert.ok(r.nb > 400, `${heure} : ${r.nb} trajets`);
    assert.deepEqual(r.defauts, [], heure);
  };
  await Promise.all(['10:00', '16:20'].map(auditer));
});

test('heure limite de retour : on rentre en partant à l’heure dite, plus en partant 8 min après', async () => {
  const { page: p, errors } = await openApp(browser, server.url, { date: '2027-03-16T11:00:00+01:00' });
  const r = await p.evaluate(async () => {
    const { noeudsAPied, memeEndroit } = await import(new URL('js/logique/marche.js', document.baseURI).href),
      G = await reseau(),
      defauts = [];
    let nb = 0;
    for (const maison of ['lac', 'val']) {
      REGLAGES.home = maison;
      const dst = noeudsDuLieu(G, 'home:');
      for (const q of PISTES.filter((x, i) => i % 7 === 0 && !'hf'.includes(x.c))) {
        const g = q.s[0],
          k = Math.floor(g.length / 4) * 2,
          src = noeudsAPied(G, { x: g[k], y: g[k + 1] }, { depart: true }),
          D = memeEndroit(src, dst) ? null : dernierDepart(G, src, dst, 3);
        if (!D || D.ski === null) continue;
        nb++;
        const rentre = m => !!dijkstra(G, src, dst, m, 3, { noTrain: true });
        if (!rentre(D.ski)) defauts.push(`${q.n} → ${maison} : impossible à ${D.ski}`);
        if (rentre(D.ski + 8)) defauts.push(`${q.n} → ${maison} : encore possible après ${D.ski}`);
      }
    }
    return { nb, defauts };
  });
  await p.close();
  assert.deepEqual(errors, []);
  assert.ok(r.nb > 20, `${r.nb} positions`);
  assert.deepEqual(r.defauts, []);
});

test('lieu loin des pistes : pas de trajet inventé, et le lieu reste visible sur la carte', async () => {
  const { page: p, errors } = await openApp(browser, server.url);
  const vers = nom =>
    p.evaluate(async n => {
      const { choisirLieuDepuis } = await import(new URL('js/trajet/lieux.js', document.baseURI).href);
      afficherEcran('vToday');
      choisirLieuDepuis('to', POINTS.find(q => q.n === n).id);
      $('#rFrom').value = 'v:lac';
      const ok = await calculerTrajet();
      return { ok: !!ok, t: $('#rOut').textContent.replace(/\s+/g, ' '), voir: !!$('#rOut [data-act=show]') };
    }, nom);
  const sommet = await vers('Aiguille de la Grande Sassière');
  assert.equal(sommet.ok, false);
  assert.match(sommet.t, /trop loin des pistes, des remontées et des navettes/);
  assert.ok(sommet.voir);
  const golf = await vers('Restaurant du Golf');
  assert.equal(golf.ok, true);
  assert.match(golf.t, /À pied jusqu’à l’arrivée/);
  await p.close();
  assert.deepEqual(errors, []);
});

test('« Le plus proche » et « Aller à… » annoncent la même durée, à toute heure', async () => {
  const comparer = async heure => {
    const { page: p, errors } = await openApp(browser, server.url, {
      date: `2027-03-16T${heure}:00+01:00`,
      serviceWorkers: 'block'
    });
    const r = await p.evaluate(async () => {
      const importer = f => import(new URL('js/' + f, document.baseURI).href),
        proche = await importer('ski/plus-proche.js'),
        { choisirLieuDepuis } = await importer('trajet/lieux.js'),
        { calculerTrajetMaintenant } = await importer('trajet/resultat.js'),
        G = await reseau(),
        ecarts = [];
      navigator.geolocation.watchPosition = () => 1;
      const minutes = t => {
        const m = t.replace(/\s/g, ' ').match(/(\d+) h (\d\d)(?!\d)|(\d+) min/);
        return !m ? 0 : m[3] ? Number(m[3]) : Number(m[1]) * 60 + Number(m[2]);
      };
      let nb = 0;
      for (const v of ['lac', 'claret', 'val', 'brev']) {
        const n = noeudsDuLieu(G, 'v:' + v)[0];
        MA_POSITION = { x: G.X[2 * n] + 12, y: G.X[2 * n + 1] + 6, acc: 10, t: Date.now() };
        for (const c of ['sante', 'manger', 'sec']) {
          proche.changerCategorieProche(c);
          await proche.afficherPlusProches();
          for (const e of [...document.querySelectorAll('#nearOut .item')].slice(0, 2)) {
            choisirLieuDepuis('to', e.querySelector('[data-id]').dataset.id);
            $('#rFrom').value = 'gps:';
            await calculerTrajetMaintenant();
            nb++;
            const a = minutes(e.querySelector('small').textContent),
              b = minutes($('#rOut').textContent);
            if (Math.abs(a - b) > 1) ecarts.push(`${v}, ${e.querySelector('b').textContent} : ${a} et ${b} min`);
          }
        }
      }
      return { nb, ecarts };
    });
    await p.close();
    assert.deepEqual(errors, []);
    assert.ok(r.nb >= 10, `${heure} : ${r.nb} lieux`);
    assert.deepEqual(r.ecarts, [], heure);
  };
  await Promise.all(['12:00', '21:00'].map(comparer));
});
