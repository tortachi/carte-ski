// Démarrage en panne : l'appli le dit, propose de réessayer et garde la cause au journal. Page nue, sans exposer() :
// les outils de test importent chaque module et feraient démarrer l'appli par un autre chemin.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { browser, preparer, serve } from './aide.mjs';

preparer();

// ouvre l'appli avec un fichier remplacé (contenu, ou null : introuvable)
async function ouvrirAvec(fichier, contenu) {
  const s = await serve({
    rewrite: (p, body) => {
      if (p !== fichier) return body;
      if (contenu === null) throw new Error('introuvable');
      return Buffer.from(contenu);
    }
  });
  const page = await browser.newPage({ serviceWorkers: 'block' });
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
  await page.goto(s.url);
  await page.waitForSelector('#loading button', { timeout: 10000 });
  const r = await page.evaluate(() => ({
    texte: document.querySelector('#loading').innerText,
    journal: JSON.parse(localStorage.getItem('tvi3.err') || '[]').map(e => ({ c: e.c, m: e.m }))
  }));
  return { page, r, fermer: async () => (await page.close(), s.close()) };
}

for (const [nom, contenu] of [
  ['d’une autre version', 'export const ancien = 1;'],
  ['introuvable', null]
])
  test(`module ${nom} : message, « Réessayer » et journal`, async () => {
    const { page, r, fermer } = await ouvrirAvec('/js/logique/lien.js', contenu);
    assert.match(r.texte, /n'a pas pu démarrer/);
    assert.match(r.texte, /Réessayer/);
    assert.equal(r.journal.length, 1);
    assert.equal(r.journal[0].c, 'démarrage');
    await Promise.all([page.waitForNavigation(), page.click('#loading button')]);
    await fermer();
  });

test('données abîmées : la cause du plantage est au journal', async () => {
  const { r, fermer } = await ouvrirAvec('/data.json', '{"pistes":[],"lifts":[],"pois":null}');
  assert.match(r.texte, /Un problème est survenu au démarrage/);
  assert.equal(r.journal.length, 1);
  assert.equal(r.journal[0].c, 'démarrage');
  await fermer();
});

test('données introuvables : notées au journal aussi', async () => {
  const { r, fermer } = await ouvrirAvec('/data.json', null);
  assert.match(r.texte, /n'a pas pu se charger/);
  assert.match(r.journal[0].m, /data\.json illisible : HTTP 404/);
  await fermer();
});
