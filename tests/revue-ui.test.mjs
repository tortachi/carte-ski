// Revue de l'interface : bandeau du trajet, plan schématique en sombre, fiche restaurant, profil, pastille Bus.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ouvrir, preparer } from './aide.mjs';

preparer();
// contraste entre deux couleurs « rgb(…) »
function contraste(a, b) {
  const lum = s => {
    const [r, g, b] = s.match(/[\d.]+/g).map(v => {
      const x = v / 255;
      return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
}

test('trajet sur la carte : bandeau compact, boutons touchables, étapes juste dessous', async () => {
  for (const [width, height] of [
    [320, 568],
    [360, 700],
    [390, 780],
    [740, 360]
  ]) {
    const { page: p, errors } = await ouvrir({ viewport: { width, height } });
    const r = await p.evaluate(async () => {
      $('#rFrom').value = 'v:lac';
      $('#rTo').value = 'v:val';
      await calculerTrajet();
      $('#rShow').click();
      const boutons = [...document.querySelectorAll('#banner button')].filter(b => !b.hidden),
        couverts = boutons.filter(b => {
          const q = b.getBoundingClientRect();
          return document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2) !== b;
        });
      $('#bannerSt').click();
      return {
        boutons: boutons.length,
        couverts: couverts.map(b => b.id),
        haut: $('#banner').offsetHeight,
        ecart: Math.round($('#rSteps').getBoundingClientRect().top - $('#banner').getBoundingClientRect().bottom)
      };
    });
    await p.close();
    assert.equal(r.boutons, 3, `${width} px`);
    assert.deepEqual(r.couverts, [], `${width} px`);
    assert.ok(r.haut <= 145, `${width} px : bandeau de ${r.haut} px`);
    assert.equal(r.ecart, 6, `${width} px`);
    assert.deepEqual(errors, []);
  }
});

test('étapes : jamais sur le bandeau, même quand « Masquer » le fait grandir d’une ligne', async () => {
  const { page: p } = await ouvrir({ viewport: { width: 900, height: 400 } });
  const r = await p.evaluate(async () => {
    $('#rFrom').value = 'v:lac';
    $('#rTo').value = 'v:val';
    await calculerTrajet();
    $('#rShow').click();
    const b = $('#banner'),
      faux = [];
    let grandit = 0;
    b.style.right = 'auto';
    for (let l = 420; l <= 760; l++) {
      b.style.width = l + 'px';
      const avant = b.offsetHeight;
      $('#bannerSt').click();
      if (b.offsetHeight > avant) grandit++;
      if ($('#rSteps').offsetTop !== b.offsetTop + b.offsetHeight + 6) faux.push(l);
      $('#bannerSt').click();
    }
    return { grandit, faux };
  });
  await p.close();
  assert.ok(r.grandit > 0, 'le cas a bien été rencontré');
  assert.deepEqual(r.faux, []);
});

test('plan schématique : boutons lisibles en clair et en sombre', async () => {
  const { page: p } = await ouvrir();
  for (const colorScheme of ['light', 'dark']) {
    await p.emulateMedia({ colorScheme });
    await p.evaluate(() => $('#vsch').classList.add('on'));
    const L = await p.evaluate(() =>
      ['#bEtat', '#schIn', '#schOut'].map(s => {
        const c = getComputedStyle($(s));
        return [s, c.color, c.backgroundColor];
      })
    );
    for (const [s, texte, fond] of L) assert.ok(contraste(texte, fond) >= 4.5, `${colorScheme} ${s} ${texte} ${fond}`);
  }
  await p.close();
});

test('fiche restaurant : appeler, site et avis sont des boutons, cuisine en français', async () => {
  const { page: p, errors } = await ouvrir();
  const r = await p.evaluate(() => {
    const o = POINTS.find(o => o.n === 'Edelweiss');
    Object.assign(trouverElement(o.id), {
      ph: '+33 (0)4 79 06 00 00; +33 6 00 00 00 00',
      cu: 'french;tex-mex;chicken',
      we: 'https://exemple.fr'
    });
    ouvrirFiche(o.id);
    const liens = [...document.querySelectorAll('#sheetBody a.btn')];
    const s = $('#sheetBody .plus summary');
    return {
      liens: liens.map(a => a.textContent.trim()),
      tel: liens[0].getAttribute('href'),
      petits: liens.filter(a => a.offsetHeight < 44).length,
      texte: $('#sheetBody .meta').textContent,
      plus: getComputedStyle(s).alignItems
    };
  });
  await p.close();
  assert.deepEqual(r.liens, ['Appeler le +33 (0)4 79 06 00 00', 'Site web', 'Menu et prix', 'Avis (Google Maps)']);
  assert.equal(r.tel, 'tel:+33479060000');
  assert.equal(r.petits, 0);
  assert.match(r.texte, /Cuisine : française, tex-mex, poulet/);
  assert.equal(r.plus, 'center');
  assert.deepEqual(errors, []);
});

test('profil et pastille Bus : légende en vrai texte, contraste suffisant ; SOS de 44 px', async () => {
  const { page: p } = await ouvrir({ viewport: { width: 320, height: 568 } });
  const r = await p.evaluate(() => {
    afficherEcran('vMap');
    const sos = $('#sosBtn').offsetWidth;
    ouvrirFiche(PISTES.find(p => p.pr && p.pr.length > 2).id);
    const legende = $('#sheetBody .prof + p'),
      li = document.createElement('ol');
    li.className = 'steps';
    li.innerHTML = '<li><span class="bg-bus ic2">Bus</span></li>';
    $('#sheetBody').append(li);
    const bus = li.querySelector('.bg-bus'),
      c = getComputedStyle(bus),
      portee = document.createRange();
    portee.selectNodeContents(bus);
    return {
      sos,
      legende: legende.textContent,
      taille: parseFloat(getComputedStyle(legende).fontSize),
      bus: [c.color, c.backgroundColor],
      deborde: portee.getBoundingClientRect().width > bus.offsetWidth
    };
  });
  await p.close();
  assert.ok(r.sos >= 44);
  assert.match(r.legende, /Profil sur le relief IGN/);
  assert.ok(r.taille >= 13);
  assert.ok(contraste(...r.bus) >= 4.5);
  assert.equal(r.deborde, false);
});

test('État des pistes : le même sur la carte, le plan schématique et la vue 3D', async () => {
  const { page: p, errors } = await ouvrir({ date: '2027-03-22T16:20:00+01:00' });
  const gris = sel => p.evaluate(s => document.querySelectorAll(s + '.ferme-sup').length, sel);
  const regler = async heure => {
    await p.evaluate(h => {
      const c = $('#etatCarte + label input');
      c.value = h;
      c.dispatchEvent(new Event('change'));
    }, heure);
  };
  await p.evaluate(() => {
    afficherEcran('vMap');
    $('#etatCarte').click();
  });
  await p.waitForFunction(() => document.querySelector('.piste.ferme-sup'));
  assert.equal(await p.evaluate(() => $('#etatCarte + label input').value), '16:20');
  const tard = await gris('#map .piste');
  // à midi, moins de pistes grises qu'en fin de journée ; le soir, toutes
  await regler('12:00');
  await p.waitForFunction(n => document.querySelectorAll('#map .piste.ferme-sup').length < n, tard);
  const midi = await gris('#map .piste');
  assert.ok(midi <= 5, `à midi, presque tout est ouvert (${midi} pistes grises)`);
  assert.ok(tard > midi && tard < 150, `à 16 h 20, une partie seulement (${tard})`);
  await p.evaluate(() => $('#bSch').click());
  await p.waitForFunction(() => document.querySelector('#vsch .sp') && !$('#msgsch').textContent);
  assert.equal(await gris('#vsch .sp'), midi);
  assert.equal(
    await p.evaluate(() => $('#bEtat').getAttribute('aria-pressed') + $('#bEtat + label input').value),
    'true12:00'
  );
  await p.evaluate(() => $('#xsch').click());
  await regler('22:00');
  await p.waitForFunction(() => document.querySelectorAll('#map .piste.ferme-sup').length === PISTES.length);
  // la 3D est repeinte à chaque changement ; éteindre depuis la 3D éteint partout
  await p.evaluate(() => ouvrir3d());
  const peintures = await p.evaluate(async () => {
    let n = 0;
    const vrai = VUE_3D.paint;
    VUE_3D.paint = () => (n++, vrai());
    $('#etat3d').click();
    for (let i = 0; i < 40 && !n; i++) await new Promise(r => setTimeout(r, 50));
    fermer3d();
    return n;
  });
  assert.equal(peintures, 1);
  assert.equal(await gris('#map .piste'), 0);
  assert.equal(await p.evaluate(() => $('#bEtat').getAttribute('aria-pressed')), 'false');
  await p.close();
  assert.deepEqual(errors, []);
});

test('Chercher : l’icône de chaque raccourci « le plus proche » est au-dessus de son nom, centrée', async () => {
  const { page: p } = await ouvrir({});
  const ecarts = await p.evaluate(() => {
    afficherEcran('vList');
    return [...document.querySelectorAll('#nearTabs button')].map(b => {
      const i = b.querySelector('.pastille').getBoundingClientRect(),
        c = b.getBoundingClientRect(),
        r = document.createRange();
      r.selectNodeContents(b.lastChild);
      return {
        dessus: i.bottom <= r.getBoundingClientRect().top + 2,
        centre: Math.abs(i.left + i.width / 2 - c.left - c.width / 2) < 1.5
      };
    });
  });
  await p.close();
  assert.equal(ecarts.length, 6);
  for (const e of ecarts) assert.deepEqual(e, { dessus: true, centre: true });
});

test('iPhone, appli installée : hauteur entière, barre d’état normale et en-tête uni collé en haut', async () => {
  const { page: p } = await ouvrir({});
  const r = await p.evaluate(() => {
    const regles = [...document.styleSheets].flatMap(f => [...f.cssRules]);
    const h = getComputedStyle($('header'));
    return {
      plein: regles.some(
        x => x instanceof CSSMediaRule && /standalone/.test(x.conditionText) && /safe-area-inset-top/.test(x.cssText)
      ),
      barre: document.querySelector('meta[name="apple-mobile-web-app-status-bar-style"]').content,
      position: h.position,
      uni: /^rgb\(/.test(h.backgroundColor),
      dessus: $('header').contains(document.elementFromPoint(innerWidth / 2, 4))
    };
  });
  await p.close();
  assert.deepEqual(r, { plein: true, barre: 'default', position: 'sticky', uni: true, dessus: true });
});

test('Calques : « Soleil et ombres » ouvre le curseur d’heure, puis rend la place au trajet', async () => {
  const { page: p, errors } = await ouvrir({ date: '2027-03-22T11:10:00+01:00' });
  await p.evaluate(() => {
    afficherEcran('vMap');
    dessinerTrajet([PISTES[0].s[0]], []);
    $('#banner').classList.add('on');
    $('#rSteps').classList.add('on');
  });
  const etat = () =>
    p.evaluate(() => ({
      barre: $('#sunbar').classList.contains('on'),
      heure: $('#sunT').textContent,
      ombre: $('#gSun image')?.getAttribute('href') || '',
      bouton: $('#sunB').getAttribute('aria-pressed'),
      bandeau: $('#banner').classList.contains('on'),
      etapes: $('#rSteps').classList.contains('on'),
      calques: $('#lay').classList.contains('on')
    }));
  await p.click('#layBtn');
  await p.click('#sunB');
  const ouvert = {
    barre: true,
    heure: '11:00',
    ombre: 'sun/o1100.png',
    bouton: 'true',
    bandeau: false,
    etapes: false,
    calques: false
  };
  assert.deepEqual(await etat(), ouvert);
  await p.fill('#sunR', '12');
  assert.deepEqual(await etat(), { ...ouvert, heure: '14:00', ombre: 'sun/o1400.png' });
  await p.click('#sunX');
  const ferme = { ...ouvert, barre: false, heure: '14:00', ombre: '', bouton: 'false', bandeau: true };
  assert.deepEqual(await etat(), ferme);
  // pendant le guidage : refusé avec un message, le guidage reste seul en haut
  await p.evaluate(() => $('#guide').classList.add('on'));
  await p.evaluate(() => $('#sunB').click());
  assert.equal((await etat()).barre, false);
  assert.match(await p.textContent('#toast'), /guidage/);
  await p.close();
  assert.deepEqual(errors, []);
});

test('carte vue de loin : noms de villages dégagés, navettes dessous, pas de grande bande vide', async () => {
  const { page: p, errors } = await ouvrir({ viewport: { width: 393, height: 850 } });
  await p.waitForSelector('.transports', { state: 'attached' });
  const r = await p.evaluate(async () => {
    // la carte s'est arrêtée : noms et icônes viennent d'être triés
    const arret = () => new Promise(f => ecouter('carte-bougee', f));
    const boites = sel =>
      [...document.querySelectorAll(sel)].map(e => e.getBoundingClientRect()).filter(b => b.width > 0);
    afficherEcran('vMap');
    centrerSur(720, 790, 1.4);
    await arret();
    const noms = boites('#gLab .lbl.v:not(.off)'),
      ronds = boites('#gPoi .poi:not(.poi-mine) .ic circle');
    const caches = noms.filter(n =>
      ronds.some(i => {
        const x = i.left + i.width / 2,
          y = i.top + i.height / 2;
        return x > n.left && x < n.right && y > n.top && y < n.bottom;
      })
    ).length;
    const serrees = document.querySelectorAll('.poi.serre').length;
    // on tire la carte très loin vers le haut : elle s'arrête près de son bord
    const m = $('#map'),
      ev = (t, x, y) =>
        m.dispatchEvent(
          new PointerEvent(t, { pointerId: 1, isPrimary: true, clientX: x, clientY: y, bubbles: true, buttons: 1 })
        );
    centrerSur(720, 790, 4);
    ev('pointerdown', 200, 700);
    for (let i = 1; i <= 60; i++) ev('pointermove', 200, 700 - i * 100);
    ev('pointerup', 200, -5300);
    await arret();
    const vide = m.getBoundingClientRect().bottom - $('#gBg image').getBoundingClientRect().bottom;
    const ordre = [...document.querySelector('#gLab').parentNode.children];
    return {
      noms: noms.length > 3,
      caches,
      serrees: serrees > 0,
      revenues: document.querySelectorAll('.poi.serre').length,
      vide: Math.round(vide),
      dessous: ordre.indexOf(document.querySelector('.transports')) < ordre.indexOf($('#gLab'))
    };
  });
  await p.close();
  assert.deepEqual(r, { noms: true, caches: 0, serrees: true, revenues: 0, vide: 60, dessous: true });
  assert.deepEqual(errors, []);
});

test('journal : une erreur répétée tient sur une ligne, un blocage de la CSP dit son élément', async () => {
  const { page: p } = await ouvrir({});
  const r = await p.evaluate(async () => {
    localStorage.removeItem('tvi3.err');
    const e = document.createElement('b');
    e.id = 'essaiCsp';
    document.body.append(e);
    e.setAttribute('style', 'color:red');
    for (let i = 0; i < 3; i++) noterErreur('répétée', 'essai.js:1', true);
    await new Promise(f => setTimeout(f, 300));
    return JSON.parse(localStorage.getItem('tvi3.err'))
      .map(x => [x.n ?? null, x.w.replace(/^.*(b#essaiCsp)/, '$1')])
      .sort();
  });
  await p.close();
  assert.deepEqual(r, [
    [null, 'b#essaiCsp'],
    [3, 'essai.js:1']
  ]);
});

test('iPhone : si l’appli passe sous la barre d’état, le titre descend sous le flou d’iOS', async () => {
  const { page: p } = await ouvrir({});
  const r = await p.evaluate(() => {
    const haut = () => parseFloat(getComputedStyle($('header')).paddingTop);
    const avant = haut();
    document.documentElement.style.setProperty('--flou', '30px');
    return [avant, haut()];
  });
  await p.close();
  assert.deepEqual(r, [6, 36]);
});

test('journal : le style qu’iOS pose dans ses listes déroulantes est ignoré, celui de l’appli est noté', async () => {
  const { page: p } = await ouvrir({});
  const r = await p.evaluate(() => {
    localStorage.removeItem('tvi3.err');
    const bloquer = (balise, style) => {
      const e = document.createElement(balise);
      document.body.append(e);
      if (style) e.style.color = 'red';
      e.dispatchEvent(
        new SecurityPolicyViolationEvent('securitypolicyviolation', {
          bubbles: true,
          composed: true,
          violatedDirective: 'style-src-attr',
          effectiveDirective: 'style-src-attr',
          blockedURI: 'inline',
          documentURI: location.href,
          originalPolicy: '',
          disposition: 'enforce',
          statusCode: 200
        })
      );
      e.remove();
      return JSON.parse(localStorage.getItem('tvi3.err') || '[]').length;
    };
    return [bloquer('select', false), bloquer('select', true), bloquer('p', false)];
  });
  await p.close();
  assert.deepEqual(r, [0, 1, 2]);
});

test('en-tête : le titre n’est pas coupé en bas (« g » de Tignes)', async () => {
  const { page: p } = await ouvrir({});
  const r = await p.evaluate(() => {
    const h = $('header h1');
    return h.scrollHeight <= h.clientHeight;
  });
  await p.close();
  assert.equal(r, true);
});

test('SOS : un bouton sur chaque écran, et le retour ramène à l’écran quitté', async () => {
  for (const viewport of [
    { width: 320, height: 568 },
    { width: 390, height: 800 },
    { width: 1280, height: 800 }
  ]) {
    const { page: p, errors: errs } = await ouvrir({ viewport });
    const grand = viewport.width > 1000;
    for (const gants of [false, true])
      for (const v of ['vToday', 'vMe', 'vMap', 'vList']) {
        const visibles = await p.evaluate(
          ([v, gants]) => {
            document.body.classList.toggle('gloves', gants);
            $('#offB').hidden = false; // en-tête le plus chargé
            afficherEcran(v);
            return ['#sosBtn', '#sosTete'].filter(s => {
              const r = $(s).getBoundingClientRect();
              return (
                r.width >= 44 &&
                r.height >= 44 &&
                r.right <= innerWidth &&
                $(s).contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))
              );
            });
          },
          [v, gants]
        );
        assert.deepEqual(visibles, [grand || v === 'vMap' ? '#sosBtn' : '#sosTete'], `${viewport.width} px, ${v}`);
      }
    if (!grand) {
      await p.evaluate(() => afficherEcran('vMe'));
      await p.click('#sosTete');
      assert.equal(await p.isVisible('#sosTete'), false);
      assert.equal(await p.textContent('#sosBack'), '← Retour');
      await p.click('#sosBack');
      assert.deepEqual(await p.evaluate(() => [$('.view.on').id, document.activeElement.id]), ['vMe', 'sosTete']);
      await p.click('[data-v=vMap]');
      await p.click('#sosBtn');
      assert.equal(await p.textContent('#sosBack'), '← Carte');
      await p.click('#sosBack');
      assert.deepEqual(await p.evaluate(() => [$('.view.on').id, document.activeElement.id]), ['vMap', 'sosBtn']);
    }
    await p.close();
    assert.deepEqual(errs, []);
  }
});

test('carte : la difficulté d’une piste se lit sans les couleurs', async () => {
  const { page: p } = await ouvrir();
  const r = await p.evaluate(() => {
    const fautes = [];
    for (const x of PISTES.filter(x => x.n)) {
      const t = document.querySelector(`#gLab [data-for="${x.id}"]`).textContent.trim(),
        attendu = 'vbrn'.includes(x.c) ? `${x.n} · ${x.c.toUpperCase()}` : x.n;
      if (t !== attendu) fautes.push(t);
    }
    return fautes;
  });
  await p.close();
  assert.deepEqual(r, []);
});

test('panneau Calques ouvert : un message ne cache aucun réglage', async () => {
  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [667, 375],
    [1280, 800]
  ]) {
    const { page: p, errors: errs } = await ouvrir({ viewport: { width, height } });
    const couverts = await p.evaluate(() => {
      afficherEcran('vMap');
      $('#layBtn').click();
      const bad = [];
      for (const gants of [false, true]) {
        document.body.classList.toggle('gloves', gants);
        avertir("La carte hors ligne n'a pas pu s'installer : l'appli marche, mais avec du réseau", true);
        bandeauAnnuler('Signalée fermée. Trajets recalculés.', () => {});
        const c = $('#lay').getBoundingClientRect();
        for (const id of ['#toast', '#ouvUndo']) {
          const m = $(id).getBoundingClientRect();
          if (m.left < 0 || m.right > innerWidth || m.top < 0) bad.push(`${gants} ${id} hors écran`);
          if (m.left < c.right && c.left < m.right && m.top < c.bottom && c.top < m.bottom)
            bad.push(`${gants ? 'gants ' : ''}${id} : ${Math.round(m.bottom)} sur ${Math.round(c.top)}`);
        }
      }
      return bad;
    });
    assert.deepEqual(couverts, [], `${width}x${height}`);
    await p.close();
    assert.deepEqual(errs, []);
  }
});

test('étapes d’un trajet : toute la ligne ouvre la fiche, même pour une piste au nom d’une lettre', async () => {
  const { page: p } = await ouvrir({ viewport: { width: 390, height: 844 } });
  await p.evaluate(() => {
    afficherEcran('vToday');
    const G = PISTES.find(x => x.n === 'G');
    const l = document.createElement('ol');
    l.className = 'steps';
    l.id = 'essai';
    l.innerHTML = `<li><span class="ic2">G</span><span><button type="button" class="inh" data-act="show" data-id="${G.id}">G</button></span><span class="t">3 min</span></li>`;
    $('#vToday').prepend(l);
  });
  const li = await p.locator('#essai li').boundingBox();
  assert.ok(li.height >= 40, `ligne de ${li.height} px`);
  await p.mouse.click(li.x + li.width - 8, li.y + 6);
  await p.waitForSelector('.sheet.on');
  assert.match(await p.textContent('.sheet'), /G/);
  await p.close();
});
