// Ouvertures des remontées dans un vrai navigateur : état reçu, coupures réseau brutales (requête coupée,
// serveur muet, fichier abîmé, ancien), hors ligne qui dure, mode essai qui ne touche pas aux vraies données,
// sauvegarde, guidage prévenu d'une fermeture, nom reçu par lien nettoyé.
// Le fichier publié (raw.githubusercontent.com) est servi par le test : aucune requête ne sort.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { lancerNavigateur, openApp, pret, serve } from './aide.mjs';

let server, browser;
before(async () => {
  server = await serve();
  browser = await lancerNavigateur();
});
after(async () => {
  await browser?.close();
  server?.close();
});

// L'appli est ouverte le 22 mars 2027 à 10:30 (openApp) ; le fichier est fabriqué à 10:25
const etat = (genere = '2027-03-22T10:25:00+01:00', remontees = { 'l:tufs': { e: 'f' }, 'l:toviere': { e: 'f' } }) =>
  JSON.stringify({
    v: 1,
    genere,
    sources: { tignes: { ok: true, lu: genere, n: 28 }, val: { ok: false, erreur: 'Bulletin indisponible' } },
    remontees
  });

// Ouvre l'appli et sert le fichier publié selon `mode` : 'ok' (corps donné), 'coupe', 'muet', 'erreur500'
async function ouvrir(opts) {
  // sans service worker : voir openApp (tests/aide.mjs) ; il est testé à part (hors-ligne.test.mjs)
  const { page, errors } = await openApp(browser, server.url, { ...opts, serviceWorkers: 'block' });
  const serveur = { mode: 'ok', corps: etat(), requetes: 0, muettes: [] };
  await page.route(/raw\.githubusercontent\.com/, r => {
    serveur.requetes++;
    if (serveur.mode === 'coupe') return r.abort('internetdisconnected');
    if (serveur.mode === 'muet') return void serveur.muettes.push(r); // ne répond pas (relâchée à la fin du test)
    r.fulfill({
      status: serveur.mode === 'erreur500' ? 500 : 200,
      contentType: 'text/plain; charset=utf-8',
      headers: { 'access-control-allow-origin': '*' },
      body: serveur.corps
    });
  });
  return { page, errors, serveur };
}
const fermee = (page, id) =>
  page.evaluate(id => masqueOuvertures()?.fermee[REMONTEES.findIndex(l => l.id === id)] ?? 0, id);

test('état reçu : pastille, fiche, carte, et le trajet contourne la remontée fermée', async () => {
  const { page, errors, serveur } = await ouvrir();
  // avant : horaires habituels, rien d'affiché
  const avant = await page.evaluate(async () => {
    afficherEcran('vToday');
    remplirLieux();
    $('#rFrom').value = 'v:claret';
    $('#rTo').value = 'v:daille';
    $('#rDep').value = '10:30';
    await calculerTrajet();
    return { pastille: !$('#ouvB').hidden, trajet: $('#rOut').textContent };
  });
  assert.equal(avant.pastille, false);
  assert.match(avant.trajet, /arrivée/);
  // état complet, comme le vrai : toutes ouvertes sauf Tufs et Tovière
  const ids = await page.evaluate(() => REMONTEES.map(l => l.id));
  serveur.corps = etat(
    undefined,
    Object.fromEntries(ids.map(id => [id, { e: id === 'l:tufs' || id === 'l:toviere' ? 'f' : 'o' }]))
  );
  assert.equal(await page.evaluate(() => telechargerOuvertures(true)), 'ok');
  assert.equal(serveur.requetes >= 1, true);
  const r = await page.evaluate(async () => {
    await calculerTrajet();
    ecrireFiche('l:tufs');
    return {
      niveau: fraicheurOuvertures().niveau,
      pastille: $('#ouvB').hidden ? null : $('#ouvB').textContent,
      carte: document.querySelectorAll('#gL .lift.ferme').length,
      icones: document.querySelectorAll('#gOuvIc .ofx').length,
      trajet: $('#rOut').textContent.replace(/\s+/g, ' '),
      etapes: [...document.querySelectorAll('#rOut .steps li')].map(li => li.textContent).join(' | '),
      fiche: document.querySelector('.ouvf')?.textContent || ''
    };
  });
  assert.equal(r.niveau, 'frais');
  assert.match(r.pastille, /Remontées · 10:25/);
  assert.ok(r.carte >= 2, 'Tufs et Tovière en pointillés (et leurs tronçons)');
  assert.equal(r.icones, 2);
  assert.match(r.trajet, /Remontées vérifiées à 10:25/);
  assert.match(r.trajet, /⛔ Évite (Tufs|Tovière) \(fermée\)/);
  assert.doesNotMatch(r.etapes, /Tufs|Tovière/);
  assert.match(r.fiche, /FERMÉE[\s\S]*relevé à 10:25[\s\S]*Je la vois OUVERTE/);
  assert.deepEqual(errors, []);
  await page.close();
});

test('coupures réseau brutales : l’état précédent reste, l’appli ne bloque pas, rien d’affiché en erreur', async () => {
  const { page, errors, serveur } = await ouvrir();
  assert.equal(await page.evaluate(() => telechargerOuvertures(true)), 'ok');
  const signature = await page.evaluate(() => signatureOuvertures());
  const essai = async (mode, corps) => {
    serveur.mode = mode;
    if (corps !== undefined) serveur.corps = corps;
    return page.evaluate(() => telechargerOuvertures(true));
  };
  // requête coupée net (tunnel, ascenseur…), réponse d'erreur du serveur
  assert.equal(await essai('coupe'), 'reseau');
  assert.equal(await essai('erreur500'), 'reseau');
  // fichiers abîmés ou piégés : refusés en entier, notés discrètement dans le journal
  assert.equal(await essai('ok', '{"v":1,"genere":'), 'invalide');
  assert.equal(await essai('ok', etat(undefined, { 'l:inventee': { e: 'f' } })), 'invalide');
  assert.equal(await essai('ok', etat('2027-03-22T12:00:00+01:00')), 'invalide', 'date dans le futur');
  assert.equal(await essai('ok', 'x'.repeat(300e3)), 'invalide', 'trop gros');
  // ancienne copie (cache d'un réseau) : ignorée
  assert.equal(await essai('ok', etat('2027-03-22T10:05:00+01:00', {})), 'ancien');
  const apres = await page.evaluate(() => ({
    signature: signatureOuvertures(),
    journal: JSON.stringify(lire(CLE_ERREURS, [])),
    toast: $('#toast')?.textContent || ''
  }));
  assert.equal(apres.signature, signature, 'masque inchangé');
  assert.match(apres.journal, /État des remontées refusé : fichier illisible/);
  assert.match(apres.journal, /remontée inconnue/);
  assert.match(apres.journal, /trop gros/);
  assert.doesNotMatch(apres.toast, /remontées/i, 'pas de message à l’écran pour un fichier refusé');
  assert.equal(await fermee(page, 'l:tufs'), 1);
  assert.deepEqual(errors, []);
  await page.close();
});

test('serveur muet : abandon au bout de 8 s, l’appli répond pendant l’attente, puis relit normalement', async () => {
  const { page, errors, serveur } = await ouvrir();
  serveur.mode = 'muet';
  const t0 = Date.now();
  const attente = page.evaluate(() => telechargerOuvertures(true));
  const pendant = await page.evaluate(async () => {
    const t = performance.now();
    await calculerTrajet();
    return { ms: performance.now() - t, double: await telechargerOuvertures(true) };
  });
  assert.ok(pendant.ms < 4000, `trajet calculé pendant l’attente en ${Math.round(pendant.ms)} ms`);
  assert.equal(await attente, 'reseau');
  assert.equal(pendant.double, 'reseau', 'une seule lecture à la fois : le 2e appel attend la 1re');
  assert.ok(Date.now() - t0 >= 7500 && Date.now() - t0 < 15000);
  // le serveur répond de nouveau : la lecture suivante doit marcher (sinon l'erreur exacte du navigateur)
  for (const r of serveur.muettes.splice(0)) await r.abort().catch(() => {});
  serveur.mode = 'ok';
  const r = await page.evaluate(() => telechargerOuvertures(true));
  const detail =
    r === 'ok'
      ? ''
      : await page.evaluate(() =>
          fetch(URL_ETAT_REMONTEES, {
            cache: 'no-store',
            credentials: 'omit',
            referrerPolicy: 'no-referrer',
            redirect: 'error'
          })
            .then(x => 'HTTP ' + x.status)
            .catch(e => String(e))
        );
  assert.equal(r, 'ok', 'lecture après le délai dépassé : ' + detail);
  assert.deepEqual(errors, []);
  await page.close();
});

test('hors ligne qui dure : l’état sert 3 h, puis retour aux horaires habituels', async () => {
  const { page, errors, serveur } = await ouvrir();
  assert.equal(await page.evaluate(() => telechargerOuvertures(true)), 'ok');
  await page.context().setOffline(true);
  const requetes = serveur.requetes;
  assert.equal(await page.evaluate(() => telechargerOuvertures(true)), 'reseau');
  assert.equal(serveur.requetes, requetes, 'hors ligne : aucune requête tentée');
  const a = async heure => {
    await page.clock.setFixedTime(new Date(`2027-03-22T${heure}:00+01:00`));
    return page.evaluate(() => {
      afficherPastille();
      return [fraicheurOuvertures().niveau, $('#ouvB').textContent];
    });
  };
  assert.deepEqual(await a('12:20'), ['vieux', 'Remontées · il y a 2 h']);
  assert.equal(await fermee(page, 'l:tufs'), 1, 'hors ligne, 1 h 55 après : encore utilisé');
  assert.deepEqual(await a('13:35'), ['theorie', 'Remontées · horaires habituels']);
  assert.equal(await fermee(page, 'l:tufs'), 0, 'plus de 3 h : horaires habituels');
  // en ligne, on pourrait en avoir un neuf : utilisé 45 min seulement
  await page.context().setOffline(false);
  assert.equal((await a('11:05'))[0], 'frais');
  assert.equal((await a('11:20'))[0], 'theorie');
  assert.deepEqual(errors, []);
  await page.close();
});

test('mode essai : l’état réel est ignoré, rien n’est lu, et les vraies données sont rendues intactes', async () => {
  // avant le séjour (pendant, l'essai s'arrête tout seul : js/donnees/essai.js)
  const { page, errors, serveur } = await ouvrir({ date: '2027-03-10T10:30:00+01:00' });
  serveur.corps = etat('2027-03-10T10:25:00+01:00');
  assert.equal(await page.evaluate(() => telechargerOuvertures(true)), 'ok');
  await page.evaluate(() => signalerRemontee('l:borsat', 'f'));
  await page.waitForTimeout(300); // écriture IndexedDB
  const vrai = await page.evaluate(() => ({
    ouv: JSON.stringify(lire('tvi3.ouv', null)),
    sig: localStorage.getItem('tvi3.sig')
  }));
  await Promise.all([page.waitForEvent('load'), page.evaluate(() => demarrerEssai('2027-03-23', 930))]);
  await pret(page);
  const requetes = serveur.requetes;
  const pendant = await page.evaluate(async () => {
    const r = await telechargerOuvertures(true);
    signalerRemontee('l:fresse', 'f'); // signalement fait pendant l'essai
    return {
      r,
      niveau: fraicheurOuvertures().niveau,
      pastille: !$('#ouvB').hidden,
      tufs: masqueOuvertures().fermee[REMONTEES.findIndex(l => l.id === 'l:tufs')],
      borsat: masqueOuvertures().fermee[REMONTEES.findIndex(l => l.id === 'l:borsat')],
      fresse: masqueOuvertures().fermee[REMONTEES.findIndex(l => l.id === 'l:fresse')]
    };
  });
  assert.deepEqual(pendant, { r: 'ignore', niveau: 'essai', pastille: false, tufs: 0, borsat: 0, fresse: 1 });
  assert.equal(serveur.requetes, requetes, 'aucune lecture pendant l’essai');
  await page.waitForTimeout(300);
  await Promise.all([page.waitForEvent('load'), page.evaluate(() => arreterEssai(true))]);
  await pret(page);
  const apres = await page.evaluate(() => ({
    ouv: JSON.stringify(lire('tvi3.ouv', null)),
    sig: localStorage.getItem('tvi3.sig')
  }));
  assert.deepEqual(apres, vrai, 'état publié et signalements rendus tels quels, sans celui de l’essai');
  assert.equal(await fermee(page, 'l:tufs'), 1);
  assert.equal(await fermee(page, 'l:borsat'), 1);
  assert.equal(await fermee(page, 'l:fresse'), 0);
  assert.deepEqual(errors, []);
  await page.close();
});

test('sauvegarde : ni l’état publié ni les signalements du jour ne partent dans le fichier', async () => {
  const { page, errors } = await ouvrir();
  assert.equal(await page.evaluate(() => telechargerOuvertures(true)), 'ok');
  const cles = await page.evaluate(() => {
    signalerRemontee('l:borsat', 'f');
    return clesSauvegarde();
  });
  assert.ok(cles.length > 0);
  assert.ok(!cles.includes('tvi3.ouv') && !cles.includes('tvi3.sig'), cles.join(', '));
  assert.deepEqual(errors, []);
  await page.close();
});

test('guidage : une remontée du trajet ferme en route, l’appli prévient et propose un autre trajet', async () => {
  const { page, errors, serveur } = await ouvrir();
  // sans position, le guidage s'arrêterait tout seul (GPS refusé)
  await page.context().grantPermissions(['geolocation']);
  await page.context().setGeolocation({ latitude: 45.45, longitude: 6.95 });
  const r = await page.evaluate(async () => {
    const G = await reseau(),
      dst = noeudsDuLieu(G, 'v:daille');
    const R = dijkstra(G, noeudsDuLieu(G, 'v:claret'), dst, 630, 2);
    const S = resumerTrajet(G, R);
    demarrerGuidage(S.steps, { dst, maxr: 2 });
    const l = S.steps.find(s => s.kind === 'l');
    return { cache: $('#gOuv').hidden, id: l.id };
  });
  assert.equal(r.cache, true);
  serveur.corps = etat(undefined, { [r.id]: { e: 'f' } });
  assert.equal(await page.evaluate(() => telechargerOuvertures(true)), 'ok');
  const bande = await page.evaluate(() => ({ cache: $('#gOuv').hidden, texte: $('#gOuvT').textContent }));
  assert.equal(bande.cache, false);
  assert.match(bande.texte, /⛔ .* fermé/);
  await page.evaluate(() => arreterGuidage());
  assert.deepEqual(errors, []);
  await page.close();
});

test('rendez-vous par lien : les caractères invisibles ou d’inversion du nom sont retirés', async () => {
  const { page, errors } = await openApp(browser, server.url);
  const ll = await page.evaluate(() => {
    const [lo, la] = deprojeter(...centreDe(parId[REMONTEES[0].id]));
    return la.toFixed(5) + ',' + lo.toFixed(5);
  });
  // « ‮ » (U+202E) retourne l'affichage du texte qui suit ; U+200B est invisible
  await page.goto(
    `${server.url}?pt=${ll}&n=${encodeURIComponent('Chez\u202e nous\u200b\u0007')}&rdv=12:30&d=2027-03-22`
  );
  await pret(page);
  await page.waitForTimeout(100);
  if (await page.evaluate(() => document.getElementById('dlgRdvIn').classList.contains('on')))
    await page.click('#rdvInYes');
  const n = await page.evaluate(() => JSON.parse(localStorage.getItem('tvi3.rdv')).n);
  assert.equal(n, 'Chez nous');
  assert.deepEqual(errors, []);
  await page.close();
});
