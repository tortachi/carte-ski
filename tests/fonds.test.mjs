// Fonds de carte en Release GitHub (tools/fonds.mjs) : archive identique d'une fois sur l'autre,
// fichiers présents conformes à tools/fonds.json, rien ne sort de l'archive hors des dossiers prévus.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { gunzipSync, gzipSync } from 'node:zlib';
import { deballer, emballer, listeFichiers } from '../tools/fonds.mjs';

const ROOT = new URL('..', import.meta.url).pathname;
const description = JSON.parse(readFileSync(ROOT + 'tools/fonds.json', 'utf8'));

test('fonds : les fichiers présents sont ceux de tools/fonds.json (sinon « npm run fonds »)', () => {
  const noms = listeFichiers();
  assert.equal(noms.length, description.fichiers, 'nombre de fichiers : lancez « npm run fonds »');
  const archive = emballer(noms.map(n => [n, readFileSync(ROOT + n)]));
  const empreinte = createHash('sha256').update(archive).digest('hex');
  assert.equal(
    empreinte,
    description.sha256,
    "fonds modifiés (npm run soleil ?) : refaire l'archive avec « npm run fonds -- --paquet » et la publier"
  );
  assert.ok(description.adresse.endsWith(`/${description.version}/${description.version}.tar.gz`));
});

test("fonds : aller-retour de l'archive, noms inattendus refusés", () => {
  const fichiers = [
    ['relief.png', Buffer.from('relief')],
    ['sun/o0800.png', Buffer.alloc(1000, 7)]
  ];
  const archive = emballer(fichiers);
  assert.deepEqual(emballer(fichiers), archive, 'même contenu, même archive');
  assert.deepEqual(
    deballer(archive).map(([n, c]) => [n, Buffer.from(c)]),
    fichiers
  );
  for (const nom of ['../index.html', 'js/main.js', 'fond/../../x.webp', '/etc/passwd']) {
    // archive retouchée à la main : le nom du premier fichier est remplacé
    const tar = gunzipSync(emballer([['relief.png', Buffer.from('x')]]));
    tar.fill(0, 0, 100);
    tar.write(nom, 0, 'ascii');
    assert.throws(() => deballer(gzipSync(tar)), /inattendu/, nom);
  }
});
