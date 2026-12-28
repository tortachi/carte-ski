// Dans un vrai navigateur (Chromium ou WebKit, voir tests/aide.mjs) : carte, plan schématique, vue 3D, Chercher et fiches.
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

test('itinéraires piétons et ski de fond : tracés, calques, fiche et recherche, hors du carnet', async () => {
  await page.evaluate(() => afficherEcran('vMap'));
  const visibles = () =>
    page.evaluate(() =>
      ['pied', 'fond'].map(
        t => [...document.querySelectorAll(`#gCh .c-${t}`)].filter(g => getComputedStyle(g).display !== 'none').length
      )
    );
  const [pied, fond] = await visibles();
  assert.ok(pied >= 2 && fond >= 1, `${pied} piétons, ${fond} fond`);
  await page.click('#layBtn');
  await page.click('#lay [data-f="pied"]');
  assert.deepEqual(await visibles(), [0, fond], 'le calque piétons masque les itinéraires, pas le ski de fond');
  await page.click('#lay [data-f="pied"]');
  await page.click('#layX');
  await page.evaluate(() =>
    document.querySelector('[data-id="c:fond-manchet"] .hit').dispatchEvent(new MouseEvent('click', { bubbles: true }))
  );
  await page.evaluate(() => ecrireFiche('c:fond-manchet'));
  const fiche = await page.textContent('#sheetBody');
  assert.match(fiche, /Ski de fond/);
  assert.match(fiche, /à vérifier auprès de la station/);
  assert.doesNotMatch(fiche, /Marquer faite/, 'pas une piste du carnet');
  await page.click('#sheetX');
  await page.evaluate(() => afficherEcran('vList'));
  await page.fill('#q', 'ouillette');
  assert.match(await page.textContent('#list [data-g="c"]'), /Itinéraire piéton/);
  await page.fill('#q', '');
  await page.evaluate(() => afficherEcran('vMap'));
});
test('plan schématique : s’ouvre, étiquettes sans chevauchement, toucher = fiche, calques respectés, retour', async () => {
  await page.evaluate(() => afficherEcran('vMap'));
  await page.click('#layBtn');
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

test('carte hors ligne : un réseau qui ne répond plus ne bloque pas le bouton', async () => {
  const { page: p, errors: errs } = await openApp(browser, server.url);
  await p.unroute(/^https?:\/\/(?!127\.0\.0\.1)/);
  await p.route(/data\.geopf\.fr/, () => {}); // aucune réponse, jamais
  // le délai de 15 s par tuile (setTimeout) passe en horloge simulée : rien n'attend réellement
  await p.clock.install();
  const fin = p.evaluate(async () => {
    const t = performance.now();
    await telechargerHorsLigne(['66000/47000', '66001/47000', '66002/47000']);
    return { busy: horsLigneEnCours, ms: performance.now() - t, toast: $('#toast').textContent };
  });
  for (let i = 0; i < 20; i++) await p.clock.runFor(1000);
  const r = await fin;
  await p.close();
  assert.equal(r.busy, false, 'bouton libéré');
  assert.ok(r.ms >= 15000 && r.ms < 60000, `abandon au bout de ${Math.round(r.ms)} ms (simulées)`);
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

test('Gigi remplacé par le Refuge de Solaise : favori et note suivent, le menu s’ouvre chez le restaurant', async () => {
  const { page: p, errors: errs } = await openApp(browser, server.url);
  await p.evaluate(() => {
    localStorage.setItem('tvi3.fav', '["o:765"]');
    localStorage.setItem('tvi3.notesRestos', '{"o:765":"Belle terrasse"}');
  });
  await p.reload();
  await pret(p);
  const r = await p.evaluate(() => {
    ecrireFiche('x12');
    const lien = [...document.querySelectorAll('#sheetBody a')].find(a => a.textContent === 'Menu et prix');
    return {
      favoris: [...favoris],
      note: $('#sheetBody textarea').value,
      lien: new URL(lien.href).hostname,
      gigi: POINTS.some(o => /gigi/i.test(o.n || '')),
      inconnus: Object.keys(CARTES_RESTOS).filter(k => !(k in PRIX_RESTOS))
    };
  });
  assert.deepEqual(r, {
    favoris: ['x12'],
    note: 'Belle terrasse',
    lien: 'www.lerefuge-valdisere.com',
    gigi: false,
    inconnus: []
  });
  assert.deepEqual(errs, []);
  await p.close();
});

test('restaurants : horaires lisibles dans la fiche, et notes personnelles enregistrées au départ de la zone', async () => {
  const r = await page.evaluate(() => {
    const o = POINTS.find(x => x.n === 'La Terrachu');
    ecrireFiche(o.id);
    const horaires = $('#sheetBody .meta').textContent;
    const zone = $('#sheetBody textarea[data-note]');
    const vide = zone.value;
    zone.value = '  Très bonne soupe  ';
    zone.dispatchEvent(new Event('change', { bubbles: true }));
    const enregistree = JSON.parse(localStorage.getItem('tvi3.notesRestos') || '{}')[o.id];
    ecrireFiche(o.id);
    const relue = $('#sheetBody textarea[data-note]').value;
    const neuve = $('#sheetBody textarea[data-note]'); // la fiche a été redessinée
    neuve.value = '';
    neuve.dispatchEvent(new Event('change', { bubbles: true }));
    const effacee = !(o.id in JSON.parse(localStorage.getItem('tvi3.notesRestos') || '{}'));
    fermerFiche();
    return { horaires, vide, enregistree, relue, effacee };
  });
  assert.match(r.horaires, /Horaires : tous les jours 07:30-19:00 · (ouvert jusqu’à 19:00|fermé en ce moment)/);
  assert.equal(r.vide, '');
  assert.equal(r.enregistree, 'Très bonne soupe');
  assert.equal(r.relue, 'Très bonne soupe');
  assert.ok(r.effacee);
});

test('boussole et 3D directement sur la carte, Schéma dans Calques', async () => {
  await page.evaluate(() => afficherEcran('vMap'));
  const r = await page.evaluate(() => ({
    affichage: !!$('#bVue'),
    boutons: [...$('.zoom').querySelectorAll('button')].map(b => b.id)
  }));
  assert.deepEqual(r, { affichage: false, boutons: ['bGps', 'bBou', 'b3d'] });
  assert.ok(await page.evaluate(() => !!$('#lay #bSch')));
});

test('boussole : la carte tourne avec le cap du téléphone, le bouton remet le nord en haut', async () => {
  await page.evaluate(() => afficherEcran('vMap'));
  await page.click('#bBou');
  await page.waitForSelector('#bBou[aria-pressed="true"]');
  // alpha 90° (absolu) = cap 270°, l’ouest : la carte tourne de 90° pour que l’ouest soit en haut
  // WebKit n’autorise pas de construire un DeviceOrientationEvent : un Event ordinaire porte les mêmes champs
  await page.evaluate(() => {
    const e = new Event('deviceorientationabsolute');
    Object.assign(e, { absolute: true, alpha: 90 });
    window.dispatchEvent(e);
  });
  await page.waitForFunction(() => parseFloat($('#vp').getAttribute('transform').slice(7)) > 89.5);
  const tourne = await page.evaluate(() => ({
    carte: parseFloat($('#vp').getAttribute('transform').slice(7)),
    etiquette: parseFloat(document.querySelector('#gLab text').getAttribute('transform').slice(7)),
    pressé: $('#bBou').getAttribute('aria-pressed')
  }));
  assert.ok(Math.abs(tourne.carte - 90) < 1, 'la carte tourne vers 90°');
  assert.ok(Math.abs(tourne.etiquette + 90) < 1, 'les étiquettes restent droites');
  assert.equal(tourne.pressé, 'true');
  await page.click('#bBou');
  const nord = await page.evaluate(() => ({
    carte: parseFloat($('#vp').getAttribute('transform').slice(7)),
    pressé: $('#bBou').getAttribute('aria-pressed')
  }));
  assert.equal(nord.carte, 0);
  assert.equal(nord.pressé, 'false');
});

test('performances : la liste de Chercher attend l’ouverture de son écran, glisser la carte ne touche pas aux icônes', async () => {
  const { page: p } = await openApp(browser, server.url);
  const r = await p.evaluate(async () => {
    const image = () => new Promise(f => requestAnimationFrame(() => requestAnimationFrame(f)));
    const lignes = () => document.querySelectorAll('#list .item').length;
    afficherEcran('vMap');
    const avant = lignes();
    afficherEcran('vList');
    const apres = lignes();
    afficherEcran('vMap');
    await image();
    const icone = document.querySelector('#gPoi .ic');
    let ecritures = 0;
    const o = new MutationObserver(l => (ecritures += l.length));
    o.observe(icone, { attributes: true });
    deplacerEcran(30, 10);
    await image();
    const glisse = ecritures,
      taille = icone.getAttribute('transform');
    centrerSur(720, 790, 7);
    await image();
    return { avant, apres: apres > 200, glisse, zoom: ecritures > 0 && icone.getAttribute('transform') !== taille };
  });
  await p.close();
  assert.deepEqual(r, { avant: 0, apres: true, glisse: 0, zoom: true });
});

// Premier ouverture du plan : le dessin se charge (fonds, relief) et les boutons + et − sont déjà là. Les toucher pendant
// ce temps ne doit pas faire d'erreur (sur un réseau lent, c'est le cas le plus courant).
test('plan schématique : + et − pendant le premier chargement, sans erreur', async () => {
  const { page: p, errors } = await openApp(browser, server.url);
  await p.evaluate(() => {
    afficherEcran('vMap');
    $('#bSch').click();
    $('#schIn').click();
    $('#schOut').click();
  });
  await p.waitForFunction(() => !$('#msgsch').textContent.includes('Dessin'), null, { timeout: 60000 });
  await p.evaluate(() => $('#xsch').click());
  await p.close();
  assert.deepEqual(errors, []);
});

test('Chercher : mots dans le désordre, pluriel, synonymes ; le lieu choisi est mis en valeur sur la carte', async () => {
  const { page: p, errors: errs } = await openApp(browser, server.url);
  await p.click('[data-v=vMap]');
  await p.click('#srchBtn');
  const chercher = async mot => {
    await p.fill('#q', mot);
    return p.evaluate(() => [...document.querySelectorAll('#list .item .nm b')].map(b => b.textContent.trim()));
  };
  assert.equal((await chercher('Pharmacies ')).length, 3);
  assert.deepEqual(await chercher('val pharmacie'), ['Pharmacie du Val Claret']);
  assert.ok((await chercher('médecin')).includes('Médival'));
  assert.ok((await chercher('snowpark val d’isère')).includes('Snowpark de Val d’Isère'));
  for (const mot of [
    'resto',
    'télésiège',
    'toilettes',
    'wc',
    'secours',
    'pique nique',
    'funiculaire',
    'supermarché',
    'distributeur'
  ])
    assert.ok((await chercher(mot)).length > 0, mot);
  assert.ok((await chercher('piste noire')).includes('Sache'));
  assert.ok((await chercher('tomeuse')).includes('Tommeuses'));
  assert.match(await p.textContent('#listN'), /^Rien d’exact, mais \d+ noms? proches?$/);
  assert.deepEqual(await chercher('zzzz'), []);
  assert.ok((await chercher('défibrillateur')).includes('Tignespace'));
  assert.deepEqual(await chercher('navette'), ['Navettes et train violet']);
  await p.click('[data-info=sInfos]');
  assert.ok(await p.isVisible('#train-versVal'));
  await p.evaluate(() => afficherEcran('vList'));
  await chercher('pharmacie du lac');
  await p.locator('#list .item .nm').first().click();
  const r = await p.evaluate(() => {
    const el = document.querySelector('#gPoi .poi.sel');
    return {
      nom: trouverElement(el.dataset.id).n,
      visible: getComputedStyle(el).display,
      dernier: !el.nextElementSibling
    };
  });
  assert.deepEqual(r, { nom: 'Pharmacie du Lac', visible: 'inline', dernier: true });
  assert.deepEqual(errs, []);
  await p.close();
});

test('Chercher : les mots d’urgence mènent à SOS, les autres pages et services se trouvent', async () => {
  const { page: p, errors: errs } = await openApp(browser, server.url);
  const chercher = mot =>
    p.evaluate(m => {
      afficherEcran('vList');
      $('#q').value = m;
      $('#q').dispatchEvent(new Event('input'));
      return [...document.querySelectorAll('#list .item b')].map(b => b.textContent);
    }, mot);
  for (const mot of ['sos', 'urgence', 'avalanche', 'accident', 'secours', '112'])
    assert.equal((await chercher(mot))[0], 'SOS et numéros d’urgence', mot);
  assert.ok((await chercher('sos')).includes('SOS Pizza'));
  await p.click('[data-info=vSos]');
  assert.ok(await p.isVisible('#vSos a[href="tel:112"]'));
  for (const [mot, id, visible] of [
    ['météo', 'vToday', '#tdTop'],
    ['réglages', 'sReg', '#sHome'],
    ['sauvegarde', 'sBk', '#bkExp'],
    ['mode essai', 'sSim', '#simGo'],
    ['nouveautés', 'sNouv', '#nouvListe'],
    ['traces', 'sJours', '#carnet']
  ]) {
    await chercher(mot);
    await p.click(`[data-info=${id}]`);
    assert.ok(await p.isVisible(visible), mot);
  }
  for (const [mot, nom] of [
    ['boulangerie', 'Chevallot Val d’Isère centre'],
    ['parking', 'Parking du Rosset'],
    ['piscine', 'Le Lagon'],
    ['office de tourisme', 'Maison de Tignes Le Lac'],
    ['laverie', 'Laverie du Portillo']
  ])
    assert.ok((await chercher(mot)).includes(nom), mot);
  assert.ok(!(await chercher('supermarché')).includes('Carmeline'), 'une boulangerie n’est pas un supermarché');
  // en choisissant un départ, seuls des lieux et SOS sont proposés ; un filtre actif ne cache pas SOS
  await p.evaluate(() => document.querySelector('[data-chercher=from]').click());
  await p.fill('#q', 'réglages');
  assert.equal(await p.locator('[data-info]').count(), 0);
  await p.fill('#q', 'urgence');
  await p.click('[data-info=vSos]');
  assert.ok(await p.isVisible('#vSos a[href="tel:112"]'));
  await p.evaluate(() => document.querySelector('#srchBtn').click());
  await p.click('#puces [data-kind="p:v"]');
  await p.fill('#q', 'urgent');
  assert.equal(await p.locator('[data-info=vSos]').count(), 1);
  assert.deepEqual(errs, []);
  await p.close();
});

test('santé, location et snowparks : calque, fiche, recherche et le plus proche', async () => {
  const { page: p, errors: errs } = await openApp(browser, server.url);
  const r = await p.evaluate(async () => {
    const pharma = POINTS.find(o => o.n === 'Pharmacie du Lac');
    afficherEcran('vMap');
    ecrireFiche(pharma.id);
    const fiche = $('#sheetBody').textContent;
    // vue de loin, une icône trop serrée est masquée (« serre ») selon l'écran : seul le calque est vérifié ici
    const vu = () => {
      const el = document.querySelector('#gPoi .poi-park');
      el.classList.remove('serre');
      return getComputedStyle(el).display;
    };
    const avant = vu();
    $('#chO [data-f="park"]').click();
    const apres = vu();
    $('#chO [data-f="park"]').click();
    afficherEcran('vList');
    $('#q').value = 'pharmacie';
    afficherListe();
    const liste = $('#list').textContent;
    changerCategorieProche('sante');
    await afficherPlusProches();
    return { fiche, avant, apres, liste, proches: document.querySelectorAll('#nearOut .item').length };
  });
  assert.match(r.fiche, /Pharmacie.*112/s);
  assert.notEqual(r.avant, 'none');
  assert.equal(r.apres, 'none', 'calque « Snowparks » masqué');
  assert.match(r.liste, /Santé \(3\).*Pharmacie du Solaise/s);
  assert.ok(r.proches > 0, 'au moins un lieu de soins accessible');
  assert.deepEqual(errs, []);
  await p.close();
});

test('SOS : un défibrillateur connu est indiqué seulement tout près', async () => {
  const { page: p, errors: errs } = await openApp(browser, server.url);
  const texte = async decalage => {
    await p.evaluate(d => {
      const o = POINTS.find(x => x.t === 'dae' && x.n === 'Tignespace');
      changerMA_POSITION({ x: o.x + d, y: o.y, acc: 8, t: Date.now(), lat: 45.468, lon: 6.904 });
      afficherEcran('vMap');
      $('#sosPos').textContent = '';
      afficherEcran('vSos');
    }, decalage);
    // le relief (altitude) se charge avant l'affichage de la position
    await p.waitForSelector('#sosPos a[href^="sms:"]');
    return p.textContent('#sosPos');
  };
  assert.match(await texte(5), /Défibrillateur connu : Tignespace à 50 m/);
  assert.doesNotMatch(await texte(250), /Défibrillateur/);
  assert.deepEqual(errs, []);
  await p.close();
});
