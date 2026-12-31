// Sauvegarder sur un téléphone, restaurer sur un autre : tout doit revenir à l'identique. Vrais boutons, vrai fichier.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, browser, openApp, preparer, pret, server } from './aide.mjs';

preparer();

// un téléphone bien rempli : une valeur pour chaque sorte de donnée gardée par l'appli
const REMPLI = {
  'tvi3.done': ['PISTE1', 'PISTE2'],
  'tvi3.doneAt': { PISTE1: '2027-03-20', PISTE2: '2027-03-21' },
  'tvi3.fav': ['PISTE1'],
  'tvi3.evite': ['PISTE1'],
  'tvi3.journee': { de: 'home:', dep: 540, etapes: [{ v: 'v:lac', n: 'Tignes Le Lac', pause: 30, h: 750 }] },
  'tvi3.pois': [{ id: 'm1', n: 'Banc au soleil', t: 'banc', x: 700.5, y: 800.25 }],
  'tvi3.notesRestos': { 'o:1': 'Très bon, réserver' },
  'tvi3.notesPistes': { PISTE1: { e: 4, t: 'Belle vue' } },
  'tvi3.mots': { '2027-03-20': 'Grand soleil' },
  'tvi3.pense': {
    txt: { allergies: 'Pénicilline' },
    resa: [],
    gens: ['Ana'],
    dep: [{ q: 'Ana', c: 1250, n: 'Courses' }]
  },
  'tvi3.trajets': [{ de: 'home:', deNom: 'Maison', a: 'v:lac', aNom: 'Tignes Le Lac' }],
  'tvi3.plan': { '2027-03-23': 'motte' },
  'tvi3.rdv': null,
  'tvi3.set': { home: 'claret', pace: 1.2, wait: 9, link: '16:15', close: '16:30', lvl: 3 },
  'tvi3.maisonSaison': 'valdaille',
  'tvi3.filt': { resto: false },
  'tvi3.bg': 'ortho',
  'tvi3.rto': 'v:daille',
  'tvi3.instOk': true,
  'tvi3.tip3d': 1,
  'tvi3.tipSch': 1
};
const J1 = '2027-03-20',
  J2 = '2027-03-21',
  TRACE1 = [
    [36000, 700, 800, 6],
    [36010, 701, 801, 6],
    [36020, 702, 802, 6]
  ],
  // les derniers points de la veille, encore dans la file : iOS a fermé l'appli avant qu'ils rejoignent la trace
  TRACE2 = [
    [50000, 710, 810, 6],
    [50010, 711, 811, 6]
  ],
  FILE2 = [
    [50020, 712, 812, 6],
    [50030, 713, 813, 6]
  ];

async function remplir(p) {
  await p.evaluate(
    async ([donnees, traces, file, j2]) => {
      const ids = PISTES.filter(x => x.n).map(x => x.id),
        texte = JSON.stringify(donnees).replaceAll('PISTE1', ids[0]).replaceAll('PISTE2', ids[1]);
      for (const [k, v] of Object.entries(JSON.parse(texte))) ecrire(k, v);
      for (const [d, a] of traces) await ecrireSuivi('tvi3.trk.' + d, JSON.stringify(a)).fini;
      ecrire('tvi3.trkq.' + j2, { k: 2, a: file });
    },
    [
      REMPLI,
      [
        [J1, TRACE1],
        [J2, TRACE2]
      ],
      FILE2,
      J2
    ]
  );
  await p.reload();
  await pret(p);
}
const ouvrirReglages = p =>
  p.evaluate(() => {
    afficherEcran('vMe');
    for (let e = $('#bkExp'); e; e = e.parentElement) if (e.tagName === 'DETAILS') e.open = true;
  });
async function exporter(p) {
  // pas de feuille de partage dans le navigateur de test : l'appli télécharge le fichier
  await p.evaluate(() => Object.defineProperty(navigator, 'canShare', { configurable: true, value: undefined }));
  await ouvrirReglages(p);
  const [fichier] = await Promise.all([p.waitForEvent('download'), p.click('#bkExp')]);
  return { nom: fichier.suggestedFilename(), texte: readFileSync(await fichier.path(), 'utf8') };
}
async function importer(p, texte, bouton) {
  await ouvrirReglages(p);
  await p.setInputFiles('#bkFile', { name: 's.json', mimeType: 'application/json', buffer: Buffer.from(texte) });
  await p.waitForSelector('#dlgBk.on');
  await p.evaluate(() => (window.avantImport = 1));
  await p.click(bouton);
  await p.waitForFunction(() => !window.avantImport && window.__exposes && !document.getElementById('loading'));
}
// ce que l'appli relit, pas seulement ce qui est écrit
const vuParAppli = p =>
  p.evaluate(
    jours => ({
      faites: [...faites].sort(),
      le: { ...FAITES_LE },
      favoris: [...favoris],
      points: mesPoints,
      reglages: REGLAGES,
      fond: fondCarte,
      traces: jours.map(d => lireTraceStockee(d))
    }),
    [J1, J2]
  );

test('sauvegarde : exportée d’un téléphone, restaurée sur un autre, tout revient à l’identique', async () => {
  const { page: a, errors: e1 } = await openApp(browser, server.url);
  await remplir(a);
  const avant = await vuParAppli(a);
  assert.deepEqual(avant.traces, [TRACE1, [...TRACE2, ...FILE2]]);
  const { nom, texte } = await exporter(a);
  assert.match(nom, /^carte-ski-sauvegarde-2027-03-22\.json$/);

  const { page: b, errors: e2 } = await openApp(browser, server.url);
  await importer(b, texte, '#bkRepl');
  assert.deepEqual(await vuParAppli(b), avant);
  // et une nouvelle sauvegarde de ce téléphone contient les mêmes données
  assert.deepEqual(JSON.parse((await exporter(b)).texte).data, JSON.parse(texte).data);
  await a.close();
  await b.close();
  assert.deepEqual([e1, e2], [[], []]);
});

test('sauvegarde : remettre la sauvegarde sur le même téléphone ne perd aucun point GPS', async () => {
  const { page: p, errors } = await openApp(browser, server.url);
  await remplir(p);
  const avant = await vuParAppli(p);
  await importer(p, (await exporter(p)).texte, '#bkRepl');
  assert.deepEqual(await vuParAppli(p), avant);
  await p.close();
  assert.deepEqual(errors, []);
});

test('sauvegarde : une ancienne sauvegarde, plus simple, fusionne sans rien effacer', async () => {
  const { page: p, errors } = await openApp(browser, server.url);
  await remplir(p);
  const avant = await vuParAppli(p),
    piste3 = await p.evaluate(() => PISTES.filter(x => x.n)[2].id);
  // premières versions : pas de date par piste, points GPS sans précision, réglages incomplets
  const ancienne = {
    app: 'carte-ski',
    v: 1,
    data: {
      'tvi3.done': JSON.stringify([piste3]),
      'tvi3.pois': JSON.stringify([{ id: 'm2', n: 'Parking', t: 'rdv', x: 1, y: 2 }]),
      'tvi3.set': JSON.stringify({ home: 'daille' }),
      ['tvi3.trk.' + J1]: JSON.stringify([
        [36010, 701, 801],
        [36030, 703, 803]
      ])
    }
  };
  await importer(p, JSON.stringify(ancienne), '#bkMerge');
  const apres = await vuParAppli(p);
  assert.deepEqual(apres.faites, [...avant.faites, piste3].sort());
  assert.deepEqual(apres.favoris, avant.favoris);
  assert.deepEqual(apres.le, avant.le);
  assert.deepEqual(
    apres.points.map(x => x.n),
    ['Banc au soleil', 'Parking']
  );
  assert.deepEqual(apres.reglages, avant.reglages, 'les réglages de ce téléphone restent');
  assert.deepEqual(apres.traces, [[...TRACE1, [36030, 703, 803]], avant.traces[1]]);
  await p.close();
  assert.deepEqual(errors, []);
});

test('sauvegarde : chaque donnée gardée par l’appli est essayée ici, ou écartée exprès', async () => {
  const { page: p } = await openApp(browser, server.url);
  const ecartees = await p.evaluate(() => [...CLES_NON_SAUVEGARDEES]);
  await p.close();
  const code = readdirSync(join(ROOT, 'js'), { recursive: true })
    .filter(f => String(f).endsWith('.js'))
    .map(f => readFileSync(join(ROOT, 'js', String(f)), 'utf8'))
    .join('\n');
  const cles = new Set(code.match(/(?<=')tvi3\.\w+(?=[.'])/g));
  // traces : essayées à part ; tvi3.pos : dernière position, gardée le temps de l'onglet seulement
  const connues = new Set([...Object.keys(REMPLI), ...ecartees, 'tvi3.trk', 'tvi3.trkq', 'tvi3.pos', 'tvi3.noir']);
  assert.deepEqual(
    [...cles].filter(k => !connues.has(k)),
    [],
    'nouvelle donnée : l’ajouter à REMPLI, ou à CLES_NON_SAUVEGARDEES'
  );
});

test('sauvegarde : import raté faute de place, les derniers points GPS restent aussi', async () => {
  const { page: p, errors } = await openApp(browser, server.url);
  await remplir(p);
  const avant = await vuParAppli(p);
  await ouvrirReglages(p);
  const texte = JSON.stringify({ app: 'carte-ski', v: 1, data: { 'tvi3.fav': '["x"]' } });
  await p.setInputFiles('#bkFile', { name: 's.json', mimeType: 'application/json', buffer: Buffer.from(texte) });
  await p.waitForSelector('#dlgBk.on');
  await p.evaluate(() => {
    // mémoire pleine : la première écriture des favoris (celle de l'import) échoue, pas la remise en place
    const vrai = Storage.prototype.setItem;
    let refus = 1;
    Storage.prototype.setItem = function (k, v) {
      if (k === 'tvi3.fav' && refus-- > 0) throw new DOMException('plein', 'QuotaExceededError');
      return vrai.call(this, k, v);
    };
  });
  await p.click('#bkRepl');
  await p.waitForFunction(() => /import annulé/.test($('#toast')?.textContent));
  await p.reload();
  await pret(p);
  assert.deepEqual(await vuParAppli(p), avant);
  await p.close();
  assert.deepEqual(errors, []);
});

// L'appli peut être fermée à tout instant : aucune trace GPS ne doit être effacée avant d'être remplacée.
test('sauvegarde : page fermée pendant un import raté, les traces GPS restent', async () => {
  const { page: p, errors } = await openApp(browser, server.url);
  await remplir(p);
  const avant = await vuParAppli(p);
  for (const bouton of ['#bkRepl', '#bkMerge']) {
    await ouvrirReglages(p);
    const texte = JSON.stringify({
      app: 'carte-ski',
      v: 1,
      data: { 'tvi3.fav': '["x"]', ['tvi3.trk.' + J1]: '[[1,2,3]]' }
    });
    await p.setInputFiles('#bkFile', { name: 's.json', mimeType: 'application/json', buffer: Buffer.from(texte) });
    await p.waitForSelector('#dlgBk.on');
    const effacees = await p.evaluate(b => {
      const vrai = Storage.prototype.setItem,
        efface = IDBObjectStore.prototype.delete,
        liste = [];
      let refus = 1;
      Storage.prototype.setItem = function (k, v) {
        if (k === 'tvi3.fav' && refus-- > 0) throw new DOMException('plein', 'QuotaExceededError');
        return vrai.call(this, k, v);
      };
      IDBObjectStore.prototype.delete = function (k) {
        liste.push(k);
        return efface.call(this, k);
      };
      $(b).click();
      return liste;
    }, bouton);
    assert.deepEqual(effacees, [], bouton + ' : aucune trace effacée');
    await p.waitForFunction(() => /import annulé/.test($('#toast')?.textContent));
    await p.reload();
    await pret(p);
    assert.deepEqual(await vuParAppli(p), avant, bouton);
  }
  await p.close();
  assert.deepEqual(errors, []);
});
