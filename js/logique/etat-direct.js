// @ts-check
/*
 * État du jour des pistes et des remontées, sans affichage ni réseau : applique aux pistes et aux remontées le
 * fichier etat.json que la tâche GitHub « État en direct » (.github/workflows/etat-direct.yml, tools/horaires.mjs
 * --etat) recopie du bulletin officiel d'ouverture toutes les 15 minutes. Le téléchargement est dans
 * js/trajet/etat-direct.js. Testé dans tests/logique.test.mjs.
 *
 * Champs posés : remontée l.etat (lettre ci-dessous), l.hd ([ouverture, fermeture] du jour), l.ferme ;
 * piste p.etat, p.dam (damée ce jour), p.ferme. Le calcul d'itinéraire évite ce qui est « ferme ».
 */
import { cle, objet } from '../base/outils.js';

// Lettres d'état du bulletin
export const ETATS_TEXTE = {
  o: 'ouverte',
  f: 'fermée',
  p: 'ouverture prévue',
  r: 'ouverture retardée',
  s: 'arrêtée pour le moment',
  h: 'hors période'
};
// États qui ferment pour le calcul (une remontée arrêtée peut repartir : le fichier est relu souvent)
const FERME_REMONTEE = new Set(['f', 's', 'h']),
  FERME_PISTE = new Set(['f', 'h']);

/**
 * @typedef {{ v: number, lu: string, maj: Record<string, string>,
 *   r: Record<string, [string, string, string, string]>, p: Record<string, [string, number, string]> }} EtatDirect
 */

/**
 * Applique l'état du jour. Seules comptent les stations dont le bulletin date du jour donné ; les pistes d'une
 * station ne comptent qu'une fois l'une d'elles ouverte (avant, le bulletin les dit toutes fermées).
 * Sans état valable, efface ce qu'une lecture précédente avait posé.
 * @param {any} E contenu de etat.json (ou null)
 * @param {any[]} pistes
 * @param {any[]} remontees
 * @param {string} jour « AAAA-MM-JJ », heure de Paris
 * @returns {{ stations: string[], remontees: number, pistes: number }} stations prises en compte, éléments touchés
 */
export function appliquerEtatDirect(E, pistes, remontees, jour) {
  for (const l of remontees) (delete l.etat, delete l.hd, delete l.ferme);
  for (const p of pistes) (delete p.etat, delete p.dam, delete p.ferme);
  const bilan = { stations: /** @type {string[]} */ ([]), remontees: 0, pistes: 0 };
  if (!E || E.v !== 1) return bilan;
  const maj = objet(E.maj),
    R = objet(E.r),
    P = objet(E.p);
  const valable = new Set(Object.keys(maj).filter(s => String(maj[s]).slice(0, 10) === jour));
  const pistesOuvertes = new Set(
    Object.values(P)
      .filter(v => Array.isArray(v) && v[0] === 'o')
      .map(v => v[2])
  );
  for (const l of remontees) {
    const v = R[cle(l.n)];
    if (!Array.isArray(v) || !valable.has(v[3])) continue;
    l.etat = v[0];
    l.hd = [v[1], v[2]];
    l.ferme = FERME_REMONTEE.has(v[0]);
    bilan.remontees++;
  }
  for (const p of pistes) {
    const v = P[p.id];
    if (!Array.isArray(v) || !valable.has(v[2]) || !pistesOuvertes.has(v[2])) continue;
    p.etat = v[0];
    p.dam = v[1] === 1;
    p.ferme = FERME_PISTE.has(v[0]);
    bilan.pistes++;
  }
  bilan.stations = [...valable];
  return bilan;
}

/**
 * Heure du bulletin le plus ancien pris en compte (« HH:MM »), pour dire de quand date l'état affiché.
 * @param {any} E
 * @param {string} jour
 * @returns {string | null}
 */
export function heureEtatDirect(E, jour) {
  const h = Object.values(objet(E?.maj))
    .map(String)
    .filter(m => m.slice(0, 10) === jour)
    .map(m => m.slice(11, 16))
    .sort();
  return h[0] ?? null;
}
