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
const HEURE_MAX = 1439;
/** Étape relue du stockage, null si elle est abîmée. @type {(e: any) => EtapeJournee | null} */
export function etapeSure(e) {
  if (!e || typeof e.v !== 'string' || typeof e.n !== 'string' || !/^[a-z]+:/.test(e.v)) return null;
  const pause = Number.isFinite(e.pause) ? Math.min(240, Math.max(0, e.pause)) : 0,
    h = Number.isFinite(e.h) && e.h !== null && e.h >= 0 && e.h <= HEURE_MAX ? e.h : null;
  return { v: e.v.slice(0, 80), n: e.n.slice(0, 80), pause, h };
}
