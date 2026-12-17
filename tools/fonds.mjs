#!/usr/bin/env node
// Fonds de carte (fond/), calques de soleil (sun/) et relief (relief.png) : ces images (13 Mo) ne sont pas
// dans le dépôt Git. Elles sont dans une « Release » GitHub, une archive par version, décrite par
// tools/fonds.json (adresse et empreinte sha256 de l'archive).
//
//   npm run fonds                 télécharge l'archive de tools/fonds.json, vérifie son empreinte et la déballe
//                                 (rien n'est téléchargé si les fichiers sont déjà là, dans la bonne version)
//   npm run fonds -- --paquet     fabrique l'archive à partir des fichiers présents (après « npm run soleil »
//                                 ou de nouveaux fonds IGN) et met à jour tools/fonds.json ; il reste à la
//                                 publier (voir docs/donnees.md)
//
// L'archive est un .tar.gz écrit et lu ici même (sans la commande tar, qui diffère selon les systèmes) :
// les mêmes fichiers donnent toujours exactement la même archive, donc la même empreinte.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync, gzipSync } from 'node:zlib';
import { SAISON } from '../js/base/saison.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DESCRIPTION = join(ROOT, 'tools', 'fonds.json');
const TEMOIN = join(ROOT, 'fond', '.version'); // empreinte de l'archive déballée en dernier
const DEPOT = 'tortachi/carte-ski';
// Seuls ces noms peuvent sortir de l'archive : une archive abîmée ou piégée n'écrit rien ailleurs.
const NOM_PERMIS = /^(fond\/[a-z0-9_]+\.webp|sun\/o\d{4}\.png|relief\.png)$/;

const sha256 = b => createHash('sha256').update(b).digest('hex');

export function listeFichiers(racine = ROOT) {
  const dossier = d =>
    existsSync(join(racine, d))
      ? readdirSync(join(racine, d))
          .map(n => `${d}/${n}`)
          .filter(f => NOM_PERMIS.test(f))
      : [];
  return [...dossier('fond'), ...dossier('sun'), 'relief.png'].sort();
}

// --- format tar (ustar), réduit à des fichiers ordinaires aux noms courts ---
function entete(nom, taille) {
  const h = Buffer.alloc(512);
  const champ = (texte, debut, longueur) => h.write(texte, debut, longueur, 'ascii');
  const octal = (n, debut, longueur) => champ(n.toString(8).padStart(longueur - 1, '0') + '\0', debut, longueur);
  champ(nom, 0, 100);
  octal(0o644, 100, 8); // droits
  octal(0, 108, 8); // propriétaire
  octal(0, 116, 8); // groupe
  octal(taille, 124, 12);
  octal(0, 136, 12); // date : toujours la même, pour une archive identique d'une fois sur l'autre
  champ('        ', 148, 8); // somme de contrôle, comptée avec des espaces à sa place
  champ('0', 156, 1); // fichier ordinaire
  champ('ustar\0' + '00', 257, 8);
  let somme = 0;
  for (const o of h) somme += o;
  champ(somme.toString(8).padStart(6, '0') + '\0 ', 148, 8);
  return h;
}

export function emballer(fichiers) {
  const morceaux = [];
  for (const [nom, contenu] of fichiers) {
    if (Buffer.byteLength(nom) > 100) throw new Error(`nom trop long pour l'archive : ${nom}`);
    morceaux.push(entete(nom, contenu.length), contenu, Buffer.alloc((512 - (contenu.length % 512)) % 512));
  }
  morceaux.push(Buffer.alloc(1024)); // fin d'archive
  return gzipSync(Buffer.concat(morceaux), { level: 9 });
}

export function deballer(archive) {
  const tar = gunzipSync(archive);
  const fichiers = [];
  for (let p = 0; p + 512 <= tar.length;) {
    const h = tar.subarray(p, p + 512);
    if (h.every(o => o === 0)) break;
    const texte = (debut, longueur) => h.toString('ascii', debut, debut + longueur).replace(/\0.*$/s, '');
    const nom = texte(0, 100);
    const taille = parseInt(texte(124, 12).trim(), 8);
    if (!NOM_PERMIS.test(nom) || texte(156, 1) !== '0' || !(taille >= 0)) {
      throw new Error(`fichier inattendu dans l'archive : ${JSON.stringify(nom)}`);
    }
    fichiers.push([nom, tar.subarray(p + 512, p + 512 + taille)]);
    p += 512 + Math.ceil(taille / 512) * 512;
  }
  return fichiers;
}

// --- commandes ---
function paquet() {
  const noms = listeFichiers();
  const archive = emballer(noms.map(n => [n, readFileSync(join(ROOT, n))]));
  const empreinte = sha256(archive);
  const version = `fonds-${SAISON.nom}-${empreinte.slice(0, 8)}`;
  const fichier = `${version}.tar.gz`;
  writeFileSync(join(ROOT, fichier), archive);
  const description = {
    version,
    adresse: `https://github.com/${DEPOT}/releases/download/${version}/${fichier}`,
    sha256: empreinte,
    fichiers: noms.length
  };
  writeFileSync(DESCRIPTION, JSON.stringify(description, null, 2) + '\n');
  writeFileSync(TEMOIN, empreinte + '\n');
  console.log(`${fichier} écrit (${noms.length} fichiers, ${(archive.length / 1e6).toFixed(1)} Mo).`);
  console.log("tools/fonds.json mis à jour. Il reste à publier l'archive : voir docs/donnees.md.");
}

async function telecharger() {
  const { adresse, sha256: attendu, version } = JSON.parse(readFileSync(DESCRIPTION, 'utf8'));
  if (existsSync(TEMOIN) && readFileSync(TEMOIN, 'utf8').trim() === attendu) {
    console.log(`Fonds déjà en place (${version}).`);
    return;
  }
  console.log(`Téléchargement de ${adresse}…`);
  const reponse = await fetch(adresse);
  if (!reponse.ok) throw new Error(`téléchargement impossible : ${reponse.status} ${reponse.statusText}`);
  const archive = Buffer.from(await reponse.arrayBuffer());
  const recu = sha256(archive);
  if (recu !== attendu) throw new Error(`l'archive reçue n'est pas la bonne (sha256 ${recu}, attendu ${attendu})`);
  const fichiers = deballer(archive);
  for (const [nom, contenu] of fichiers) {
    mkdirSync(dirname(join(ROOT, nom)), { recursive: true });
    writeFileSync(join(ROOT, nom), contenu);
  }
  writeFileSync(TEMOIN, attendu + '\n');
  console.log(`${fichiers.length} fichiers déballés (${version}).`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    if (process.argv.includes('--paquet')) paquet();
    else await telecharger();
  } catch (e) {
    console.error(`Fonds : ${e.message}`);
    process.exit(1);
  }
}
