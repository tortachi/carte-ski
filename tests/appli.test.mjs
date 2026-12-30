// Dans un vrai navigateur (Chromium ou WebKit, voir tests/aide.mjs) : démarrage, journal des erreurs, sécurité, accessibilité, mentions.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { browser, errors, openApp, page, preparer, pret, server } from './aide.mjs';
import { NOUVEAUTES as NOUVEAUTES_TEST } from '../js/base/nouveautes.js';

preparer({ avecPage: true });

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

test('emojis : un nom coupé à 40 caractères ne casse jamais un emoji', async () => {
  const r = await page.evaluate(() => {
    const s = 'a'.repeat(39) + '🎿🎿';
    return { cut: couper(s, 40), bad: /[\uD800-\uDBFF]$/.test(couper(s, 40)) };
  });
  assert.equal(r.cut, 'a'.repeat(39) + '🎿');
  assert.equal(r.bad, false);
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

test('accessibilité : listes en vrais boutons, focus gardé dans les fenêtres puis rendu', async () => {
  const { page: p, errors: errs } = await openApp(browser, server.url);
  await p.evaluate(() => afficherEcran('vMe'));
  const divs = await p.evaluate(() => document.querySelectorAll('div.nm, span.chip[data-act]').length);
  assert.equal(divs, 0, 'plus aucun élément cliquable inaccessible au clavier');
  // « Mes données » est replié : on l'ouvre comme le fait le bouton du haut (un bouton replié n'a pas de focus)
  await p.evaluate(() => (document.querySelector('#sBk > details').open = true));
  await p.focus('#reset');
  await p.keyboard.press('Enter');
  // le focus entre dans la fenêtre à l'image suivante (requestAnimationFrame, js/donnees/fenetres.js) : on attend ce résultat, pas un délai
  await p.waitForFunction(() => document.getElementById('dlgReset').contains(document.activeElement));
  const inside = () => p.evaluate(() => document.getElementById('dlgReset').contains(document.activeElement));
  assert.ok(await inside(), 'le focus entre dans la fenêtre');
  for (let i = 0; i < 6; i++) await p.keyboard.press('Tab');
  assert.ok(await inside(), 'Tab ne sort pas de la fenêtre');
  await p.keyboard.press('Escape');
  await p.waitForFunction(() => document.activeElement.id === 'reset');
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

test('sécurité : la page déclare une CSP stricte pour les scripts', async () => {
  const csp = await page.evaluate(
    () => document.querySelector('meta[http-equiv="Content-Security-Policy"]')?.content || ''
  );
  assert.match(csp, /script-src 'self'(;|$)/);
  assert.match(csp, /object-src 'none'/);
  // tout l'appli a démarré et a été utilisée par les tests précédents sans aucun blocage de la CSP
  assert.deepEqual(errors, []);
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

test('nouveautés : listées dans Séjour, annoncées une seule fois après une mise à jour', async () => {
  const { page: p } = await openApp(browser, server.url);
  const premier = await p.evaluate(() => ({
    vue: localStorage.getItem('tvi3.nouv'),
    annonce: document.getElementById('toast')?.textContent || '',
    jour: document.querySelectorAll('#nouvListe > h4').length,
    visibles: document.querySelectorAll('#nouvListe > ul > li').length,
    replis: [...document.querySelectorAll('#nouvListe > details:not([open]) > summary')].map(s => s.textContent),
    points: document.querySelectorAll('#nouvListe li').length
  }));
  // premier lancement : la dernière nouveauté est notée comme vue, sans annonce
  assert.equal(premier.vue, JSON.stringify(NOUVEAUTES_TEST[0].jour));
  assert.doesNotMatch(premier.annonce, /Nouveautés/);
  // l'essentiel du dernier jour, le reste et les jours d'avant repliés : rien ne manque
  assert.equal(premier.jour, 1);
  assert.ok(premier.visibles >= 1 && premier.visibles <= 6);
  assert.equal(premier.replis.filter(t => /\d{4}$/.test(t.trim())).length, NOUVEAUTES_TEST.length - 1);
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
