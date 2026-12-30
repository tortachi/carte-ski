// @ts-check
/*
 * Lien reçu de l'autre (journée, rendez-vous, point), retrouvé dans un message collé. Pur calcul, testé dans
 * tests/coller-lien.test.mjs.
 */
const PARAMETRES = ['pt', 'n', 'rdv', 'd'];
/**
 * @param {string} texte message entier ou lien seul
 * @param {string} appli adresse de l'appli, sans paramètres
 * @returns {{ recherche: string, journee: string } | null} null : aucun lien de l'appli
 */
export function lienRecu(texte, appli) {
  for (const brut of String(texte)
    .slice(0, 20000)
    .match(/https?:\/\/[^\s<>"«»]+/g) ?? []) {
    /** @type {URL} */
    let u;
    try {
      u = new URL(brut.replace(/[.,;]+$/, ''));
    } catch (e) {
      continue;
    }
    // un autre site ne remplit jamais l'appli
    if (u.origin + u.pathname.replace(/index\.html$/, '') !== appli.replace(/index\.html$/, '')) continue;
    if (u.hash.startsWith('#journee=')) return { recherche: '', journee: u.hash };
    if (!u.searchParams.get('pt')) continue;
    const q = new URLSearchParams();
    for (const p of PARAMETRES) if (u.searchParams.has(p)) q.set(p, /** @type {string} */ (u.searchParams.get(p)));
    return { recherche: '?' + q, journee: '' };
  }
  return null;
}
