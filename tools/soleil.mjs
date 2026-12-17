// Fabrique les calques d'ombre sun/oHHMM.png (8:00 à 18:00, toutes les 30 minutes) à partir du relief
// (relief.png) et de la position du soleil le jour SAISON.calquesSoleil (js/base/saison.js), puis met à jour
// l'ensoleillement de chaque piste dans data.json (champ « sun » : 21 chiffres, de 0 = à l'ombre à 9 = au soleil,
// un par calque ; seul ce champ est réécrit, le reste du fichier ne bouge pas).
//   npm run soleil                 refait les 21 calques et le champ « sun » des pistes
//   npm run soleil -- --verifier   compare seulement avec les fichiers actuels (rien n'est écrit)
// Chaque calque a la taille du relief (une case = environ 41 m) : bleu nuit à demi transparent à l'ombre,
// transparent au soleil. Calcul : js/logique/soleil.js (le même que pour la vue 3D et les conditions de neige).
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { PNG } from 'pngjs';
import { CADRE_GEO, projeter } from '../js/base/constantes.js';
import { heureTexte } from '../js/base/outils.js';
import { SAISON } from '../js/base/saison.js';
import { HEURES_CALQUES, ombres, positionSoleil } from '../js/logique/soleil.js';

const ROOT = new URL('..', import.meta.url).pathname;
const OMBRE = [20, 35, 80, 110]; // couleur (rouge, vert, bleu, opacité) d'une case à l'ombre

// relief.png : altitude en décimètres, codée sur le rouge (octet haut) et le vert (octet bas)
export function lireRelief(fichier = join(ROOT, 'relief.png')) {
  const png = PNG.sync.read(readFileSync(fichier));
  const alt = new Float64Array(png.width * png.height);
  for (let i = 0; i < alt.length; i++) alt[i] = ((png.data[i * 4] << 8) | png.data[i * 4 + 1]) / 10;
  // cadre du relief en unités de carte (10 m), comme dans js/carte/relief.js
  const [xo, yn] = projeter(CADRE_GEO[0], CADRE_GEO[3]),
    [xe, ys] = projeter(CADRE_GEO[1], CADRE_GEO[2]);
  return {
    alt,
    largeur: png.width,
    hauteur: png.height,
    pasX: ((xe - xo) / (png.width - 1)) * 10,
    pasY: ((ys - yn) / (png.height - 1)) * 10
  };
}

export const nomCalque = m => `sun/o${heureTexte(m).replace(':', '')}.png`;

// ombres du calque de m minutes, au jour donné
export function calque(relief, jour, m) {
  const [az, h] = positionSoleil(jour, m);
  return ombres(relief, az, h);
}

// part des cases où le calque calculé et le fichier existant sont d'accord (0 à 1)
export function accord(masque, fichier) {
  const png = PNG.sync.read(readFileSync(fichier));
  let ok = 0;
  for (let i = 0; i < masque.length; i++) if ((png.data[i * 4 + 3] > 0 ? 1 : 0) === masque[i]) ok++;
  return ok / masque.length;
}

// Ensoleillement d'une piste : part de ses points au soleil dans chaque calque, de 0 à 9 (un chiffre par calque).
// Les tronçons sont parcourus tous les 10 m ; un point prend la case du relief la plus proche.
export function ensoleillement(relief, piste, masques) {
  const [xo, yn] = projeter(CADRE_GEO[0], CADRE_GEO[3]),
    [xe, ys] = projeter(CADRE_GEO[1], CADRE_GEO[2]);
  const cases = [];
  for (const s of piste.s)
    for (let i = 0; i + 2 < s.length; i += 2) {
      const n = Math.max(1, Math.ceil(Math.hypot(s[i + 2] - s[i], s[i + 3] - s[i + 1])));
      for (let k = 0; k < n; k++) {
        const x = s[i] + ((s[i + 2] - s[i]) * k) / n,
          y = s[i + 1] + ((s[i + 3] - s[i + 1]) * k) / n;
        const c = Math.round(((x - xo) / (xe - xo)) * (relief.largeur - 1)),
          r = Math.round(((y - yn) / (ys - yn)) * (relief.hauteur - 1));
        cases.push(r * relief.largeur + c);
      }
    }
  return masques.map(m => Math.round((cases.filter(i => !m[i]).length / cases.length) * 9)).join('');
}

// masque d'un calque existant (1 à l'ombre)
export const lireCalque = fichier => {
  const png = PNG.sync.read(readFileSync(fichier));
  return Uint8Array.from({ length: png.width * png.height }, (_, i) => (png.data[i * 4 + 3] > 0 ? 1 : 0));
};

function ecrireCalque(relief, masque, fichier) {
  const png = new PNG({ width: relief.largeur, height: relief.hauteur });
  for (let i = 0; i < masque.length; i++) {
    const c = masque[i] ? OMBRE : [OMBRE[0], OMBRE[1], OMBRE[2], 0];
    png.data.set(c, i * 4);
  }
  writeFileSync(fichier, PNG.sync.write(png, { colorType: 6 }));
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  const verifier = process.argv.includes('--verifier');
  const relief = lireRelief();
  const jour = SAISON.calquesSoleil;
  console.log(`Calques d'ombre du ${jour}${verifier ? ' (vérification, rien n’est écrit)' : ''}`);
  const masques = HEURES_CALQUES.map(m => calque(relief, jour, m));
  HEURES_CALQUES.forEach((m, i) => {
    const f = join(ROOT, nomCalque(m));
    if (verifier) console.log(`${nomCalque(m)} : ${(accord(masques[i], f) * 100).toFixed(1)} % des cases identiques`);
    else ecrireCalque(relief, masques[i], f);
  });
  // champ « sun » des pistes de data.json, remplacé dans le texte du fichier (dans l'ordre des pistes)
  const fichier = join(ROOT, 'data.json'),
    texte = readFileSync(fichier, 'utf8'),
    pistes = JSON.parse(texte).pistes.filter(p => p.sun);
  const calcules = pistes.map(p => ensoleillement(relief, p, masques));
  if (verifier) {
    let egaux = 0,
      total = 0;
    pistes.forEach((p, i) => [...p.sun].forEach((c, j) => (total++, (egaux += +(c === calcules[i][j])))));
    console.log(`Ensoleillement des pistes : ${((egaux / total) * 100).toFixed(1)} % des chiffres identiques`);
  } else {
    let i = 0;
    const nouveau = texte.replace(/"sun":"\d{21}"/g, () => `"sun":"${calcules[i++]}"`);
    if (i !== pistes.length) throw new Error(`data.json : ${i} champs « sun » trouvés pour ${pistes.length} pistes`);
    writeFileSync(fichier, nouveau);
    console.log(
      `${HEURES_CALQUES.length} calques écrits dans sun/, ${i} pistes mises à jour ; lancer ensuite npm run sw`
    );
  }
}
