// @ts-check
/*
 * Journée par étapes : enchaîne les trajets d'un lieu au suivant, avec le temps passé à chaque étape et les heures
 * voulues (« déjeuner à 12:30 »), jusqu'au retour. Les trajets sont calculés par la fonction reçue en paramètre : pur
 * calcul, testé dans tests/logique.test.mjs.
 */
/** Étape choisie : lieu (valeur d'une liste De / À), nom, minutes sur place, heure voulue (minutes depuis minuit). @typedef {{ v: string, n: string, pause: number, h: number | null }} EtapeJournee */
/**
 * Un tronçon de la journée. R : trajet, null si aucun ; dep, arr : départ et arrivée (minutes) ; libre : minutes
 * d'avance sur l'heure voulue ; retard : minutes de retard ; quitter : heure à laquelle on quitte l'étape.
 * @template T
 * @typedef {{ de: string, a: EtapeJournee, R: T | null, dep: number, arr: number, libre: number, retard: number, quitter: number }} Troncon
 */
/**
 * @template {{ t: number }} T
 * @param {string} de lieu de départ
 * @param {number} dep heure de départ (minutes)
 * @param {EtapeJournee[]} etapes la dernière est le retour
 * @param {(de: string, a: string, dep: number) => T | null} trajet
 * @returns {Troncon<T>[]} s'arrête au premier tronçon sans trajet
 */
export function enchainer(de, dep, etapes, trajet) {
  /** @type {Troncon<T>[]} */
  const journee = [];
  let lieu = de,
    heure = dep;
  for (const a of etapes) {
    const R = trajet(lieu, a.v, heure),
      arr = R ? heure + R.t / 60 : NaN,
      ecart = R && a.h !== null ? a.h - arr : 0,
      quitter = arr + Math.max(0, ecart) + a.pause;
    journee.push({ de: lieu, a, R, dep: heure, arr, libre: Math.max(0, ecart), retard: Math.max(0, -ecart), quitter });
    if (!R) break;
    [lieu, heure] = [a.v, quitter];
  }
  return journee;
}
/**
 * Les ordres les plus prometteurs, le meilleur d'abord : retour le plus tôt, une minute de retard sur une heure voulue
 * en valant cinq. Durées estimées une fois pour toutes ; l'appelant vérifie avec les vraies heures.
 * @param {number} dep
 * @param {{ pause: number, h: number | null }[]} etapes
 * @param {number[][]} durees minutes ; ligne 0 : le départ, puis les étapes ; dernière colonne : le retour
 * @param {number} nombre
 * @returns {number[][]}
 */
export function ordresPossibles(dep, etapes, durees, nombre) {
  /** @type {{ note: number, ordre: number[] }[]} */
  const trouves = [];
  /** @type {(de: number, heure: number, retard: number, ordre: number[]) => void} */
  const suivre = (de, heure, retard, ordre) => {
    // l'heure et le retard ne font que monter : inutile de finir un ordre déjà moins bon que ceux gardés
    if (heure + 5 * retard >= (trouves[nombre - 1]?.note ?? Infinity)) return;
    if (ordre.length === etapes.length) {
      const note = heure + durees[de][etapes.length] + 5 * retard;
      if (!Number.isFinite(note)) return;
      trouves.push({ note, ordre });
      trouves.sort((a, b) => a.note - b.note).splice(nombre);
      return;
    }
    etapes.forEach((e, i) => {
      if (ordre.includes(i)) return;
      const arr = heure + durees[de][i],
        ecart = e.h === null ? 0 : e.h - arr;
      if (Number.isFinite(arr))
        suivre(i + 1, arr + Math.max(0, ecart) + e.pause, retard + Math.max(0, -ecart), [...ordre, i]);
    });
  };
  suivre(0, dep, 0, []);
  return trouves.map(t => t.ordre);
}
const HEURE_MAX = 1439;
/** Étape relue du stockage, null si elle est abîmée. @type {(e: any) => EtapeJournee | null} */
export function etapeSure(e) {
  if (!e || typeof e.v !== 'string' || typeof e.n !== 'string' || !/^[a-z]+:/.test(e.v)) return null;
  const pause = Number.isFinite(e.pause) ? Math.min(240, Math.max(0, e.pause)) : 0,
    h = Number.isFinite(e.h) && e.h !== null && e.h >= 0 && e.h <= HEURE_MAX ? e.h : null;
  return { v: e.v.slice(0, 80), n: e.n.slice(0, 80), pause, h };
}
