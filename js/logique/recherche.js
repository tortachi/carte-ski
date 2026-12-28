// @ts-check
/*
 * Comparaison du texte cherché avec un nom et son genre (« télésiège », « noire », « toilettes ») : mots dans
 * n'importe quel ordre, pluriels, accents, et fautes de frappe en dernier recours. Sans affichage, testé dans Node.
 */
import { cle } from '../base/outils.js';

const PETITS_MOTS = new Set(['a', 'au', 'aux', 'd', 'de', 'des', 'du', 'en', 'et', 'l', 'la', 'le', 'les']);

/** Mots d'un texte, sans accent ni « s » final ; l'iPhone tape l'apostrophe courbe. @type {(t: string) => string[]} */
const motsDe = texte =>
  cle(texte)
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .map(m => (m.length > 4 ? m.replace(/s$/, '') : m));

/** Nombre de lettres à ajouter, retirer ou changer pour passer de a à b. @type {(a: string, b: string) => number} */
export function ecart(a, b) {
  let ligne = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const suite = [i];
    for (let j = 1; j <= b.length; j++)
      suite[j] = Math.min(ligne[j] + 1, suite[j - 1] + 1, ligne[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    ligne = suite;
  }
  return ligne[b.length];
}
// même première lettre, et une faute pour un mot de 4 à 6 lettres, deux au-delà
/** @type {(cherche: string, mot: string) => boolean} */
const ressemble = (cherche, mot) =>
  cherche.length >= 4 && cherche[0] === mot[0] && ecart(cherche, mot) <= (cherche.length > 6 ? 2 : 1);

/**
 * Prépare la recherche d'un texte. La fonction rendue dit si un lieu convient : chaque mot doit être dans son nom
 * (même au milieu) ou commencer un mot de son genre.
 * @param {string} texte
 * @param {boolean} [tolerant] accepter les fautes de frappe
 * @returns {(nom: string, genre?: string) => boolean}
 */
export function preparerRecherche(texte, tolerant = false) {
  const q = cle(texte),
    tous = motsDe(texte),
    utiles = tous.filter(m => !PETITS_MOTS.has(m)),
    mots = utiles.length ? utiles : tous;
  return (nom, genre = '') => {
    const n = cle(nom || '');
    if (n.includes(q)) return true;
    if (!mots.length) return false;
    const duGenre = motsDe(genre),
      proches = tolerant ? [...motsDe(n), ...duGenre] : [];
    return mots.every(m => n.includes(m) || duGenre.some(g => g.startsWith(m)) || proches.some(p => ressemble(m, p)));
  };
}
