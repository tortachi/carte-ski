// @ts-check
/*
 * « Ma journée » : calcul des tronçons (préférence, pistes évitées, piste choisie descendue en entier) et meilleur
 * ordre des étapes. L'affichage est dans journee.js.
 */
import { PISTES, REGLAGES, REMONTEES } from '../etat.js';
import { enchainer, ordresPossibles } from '../logique/journee.js';
import { departDemain, dijkstra, noeudsDuLieu } from './calcul.js';
import { trajetChoisi } from './preferences.js';
/** @typedef {import('../logique/journee.js').EtapeJournee} EtapeJournee */
/** @typedef {import('../logique/reseau.js').Reseau} Reseau */
/** @typedef {import('../logique/itineraire.js').Trajet} Trajet */
/** @typedef {import('../logique/journee.js').Troncon<Trajet>} Troncon */
/** @typedef {import('./journee-donnees.js').Journee} Journee */
const RETOUR = () => ({ v: 'home:', n: 'Maison', pause: 0, h: /** @type {null} */ (null) });
/* Une piste choisie comme étape se descend : on y arrive en haut (pt:), on la quitte en bas (pb:) */
/** @type {(etapes: EtapeJournee[]) => EtapeJournee[]} */
export const avecDescentes = etapes =>
  etapes.flatMap(e =>
    e.v.startsWith('pt:')
      ? [
          { ...e, pause: 0 },
          { v: 'pb:' + e.v.slice(3), n: e.n + ' (bas)', pause: e.pause, h: null }
        ]
      : [e]
  );
/** @type {(G: Reseau, id: string, src: number[], dst: number[], dep: number) => Trajet | null} */
function descendrePiste(G, id, src, dst, dep) {
  const evites = {
    pistes: new Set(PISTES.flatMap((p, i) => (p.id === id ? [] : [i]))),
    remontees: new Set(REMONTEES.keys())
  };
  return dijkstra(G, src, dst, dep, 3, { noBus: true, evites });
}
/** Trajet d'un lieu au suivant ; opt.gout remplace la préférence choisie. @type {(G: Reseau, de: string, a: string, dep: number, opt: import('./calcul.js').OptionsTrajet) => Trajet | null} */
export function trajetEtape(G, de, a, dep, opt) {
  const src = noeudsDuLieu(G, de, true),
    dst = noeudsDuLieu(G, a);
  if (!src.length || !dst.length) return null;
  if (de.startsWith('pt:') && a === 'pb:' + de.slice(3)) {
    const R = descendrePiste(G, de.slice(3), src, dst, dep);
    if (R) return R;
  }
  return trajetChoisi(G, src, dst, dep, REGLAGES.lvl, opt);
}
/**
 * Les tronçons de la journée, dans l'ordre choisi. rapide : trajets les plus rapides, sans la préférence, et gardés en
 * mémoire, pour comparer beaucoup d'ordres.
 * @type {(G: Reseau, j: Journee, rapide?: Map<string, Trajet | null>) => Troncon[]}
 */
export function calculer(G, j, rapide) {
  const opt = { demain: departDemain(j.dep), ...(rapide && { gout: RAPIDE }) },
    memoire = rapide ?? new Map();
  return enchainer(j.de, j.dep, [...avecDescentes(j.etapes), RETOUR()], (de, a, dep) => {
    const cle = `${de}|${a}|${dep}`;
    if (!memoire.has(cle)) memoire.set(cle, trajetEtape(G, de, a, dep, opt));
    return memoire.get(cle) ?? null;
  });
}
/** @type {import('../logique/gouts.js').Gout} */
const RAPIDE = 'rapide';
const MATINEE = 600, // 10 h : toutes les remontées tournent, les durées ne comptent pas l'attente de l'ouverture
  A_VERIFIER = 40, // ordres recalculés avec les vraies heures, au plus rapide : tous jusqu'à 4 étapes
  FINALISTES = 24, // recalculés avec la préférence, bien plus longue à calculer : les 3 premiers, puis tant qu'il
  TEMPS_MAX = 2000, // reste du temps (ms)
  GAIN_MIN = 5; // minutes : en dessous, l'ordre choisi est gardé
/** Bilan d'un ordre : heure de retour et retard sur les heures voulues ; null si on ne peut pas rentrer. @type {(T: Troncon[], n: number) => { retour: number, note: number } | null} */
function bilanOrdre(T, n) {
  const fin = T[T.length - 1];
  if (T.length !== n || !fin?.R) return null;
  const retard = T.reduce((s, t) => s + (t.retard >= 1 ? t.retard : 0), 0);
  return { retour: fin.arr, note: fin.arr + 5 * retard };
}
/**
 * Étapes rangées pour rentrer le plus tôt en respectant les heures voulues ; « convient » si l'ordre actuel est déjà
 * bon, « aucun » si on ne peut rentrer dans aucun ordre essayé.
 * avant : heure de retour actuelle, null si le retour était impossible.
 * @param {Reseau} G
 * @param {Journee} j
 * @returns {{ etapes: EtapeJournee[], retour: number, avant: number | null } | 'convient' | 'aucun'}
 */
export function meilleurOrdre(G, j) {
  const n = j.etapes.length,
    ref = Math.max(j.dep, MATINEE),
    opt = { demain: departDemain(j.dep), gout: RAPIDE },
    entrees = [...j.etapes, RETOUR()].map(e => e.v),
    sorties = [j.de, ...j.etapes.map(e => e.v.replace(/^pt:/, 'pb:'))],
    /** @type {(de: string, a: string) => number} */
    minutes = (de, a) => (trajetEtape(G, de, a, ref, opt)?.t ?? Infinity) / 60,
    durees = sorties.map((s, a) => entrees.map((e, b) => (a === b + 1 || (!a && b === n) ? Infinity : minutes(s, e)))),
    sur = j.etapes.map((e, i) => ({
      h: e.h,
      pause: e.pause + (e.v.startsWith('pt:') ? minutes(e.v, sorties[i + 1]) : 0)
    })),
    /** @type {Map<string, Trajet | null>} */
    memoire = new Map(),
    nb = avecDescentes(j.etapes).length + 1,
    actuel = bilanOrdre(calculer(G, j), nb),
    finalistes = ordresPossibles(j.dep, sur, durees, A_VERIFIER)
      .map(ordre => ordre.map(i => j.etapes[i]))
      .map(etapes => ({ etapes, note: bilanOrdre(calculer(G, { ...j, etapes }, memoire), nb)?.note ?? Infinity }))
      .sort((a, b) => a.note - b.note)
      .slice(0, FINALISTES);
  /** @type {{ etapes: EtapeJournee[], retour: number, note: number } | null} */
  let mieux = null;
  const fin = performance.now() + TEMPS_MAX;
  for (const [i, { etapes }] of finalistes.entries()) {
    if (i >= 3 && performance.now() > fin) break;
    const b = bilanOrdre(calculer(G, { ...j, etapes }), nb);
    if (b && b.note < (mieux?.note ?? Infinity)) mieux = { etapes, ...b };
  }
  if (!mieux) return actuel ? 'convient' : 'aucun';
  if (actuel && actuel.note - mieux.note < GAIN_MIN) return 'convient';
  return { etapes: mieux.etapes, retour: mieux.retour, avant: actuel?.retour ?? null };
}
