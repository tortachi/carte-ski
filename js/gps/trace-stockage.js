// @ts-check
/*
 * Trace du jour : stockage par lots (trace complète et file d'attente dans le téléphone), points ajoutés
 * à chaque position GPS, effacement. Le suivi (position, guidage) est dans suivi.js.
 */
import { projeter } from '../base/constantes.js';
import { noterErreur } from '../base/erreurs.js';
import { signaler } from '../base/evenements.js';
import { avertir, tableau } from '../base/outils.js';
import { ecrire, ecrireSuivi, lire, supprimer, surCoupureLongue, surGrosErreur } from '../base/stockage.js';
import { aujourdhui, secondesDe } from '../base/temps.js';
import { REGLAGES } from '../etat.js';

/** Point enregistré : secondes depuis minuit, x, y, et la précision en mètres si elle est connue. @typedef {number[]} PointTrace */
/** @type {PointTrace | null} */
let dernierPoint = null;
/** @type {() => void} */
export const reinitialiserDernierPoint = () => (dernierPoint = null);

/** @type {(d: string) => string} */
const cleTrace = d => 'tvi3.trk.' + d;
/* Trace du jour en cours d'enregistrement : gardée en mémoire et écrite dans le stockage par lots
 * (au plus toutes les 30 s, et dès que l'appli passe en arrière-plan ou s'arrête). Réécrire toute la
 * trace à chaque position, comme avant, coûtait de plus en plus cher au fil de la journée (batterie). */
// Deux écritures : la file tvi3.trkq.AAAA-MM-JJ = { k, a } (k = points déjà dans la trace complète, a = les suivants),
// petite, écrite toutes les 15 s dans localStorage (synchrone : elle part même si la page se ferme) ; la trace
// complète tvi3.trk.AAAA-MM-JJ, qui pèse plus lourd, n'est réécrite entière que toutes les 5 min.
/** @type {(d: string) => string} */
const cleFile = d => 'tvi3.trkq.' + d;
/** d : jour ; a : points ; k : points déjà dans la trace complète. @type {{ d: string, a: PointTrace[], k: number } | null} */
let traceEnMemoire = null;
let traceAEcrire = false,
  derniereEcritureTrace = 0,
  derniereConsolidation = 0;
const ECRITURE_TRACE = 15000; // au pire 15 s de points perdus si iOS ferme l'appli brutalement
const CONSOLIDATION_TRACE = 300000;
// « enregistrement en cours aujourd'hui » : gardé pour reprendre si Safari recharge l'appli (arrière-plan,
// manque de mémoire, mise à jour). Contient le jour, pour ne jamais reprendre l'enregistrement de la veille.
export const CLE_ENREGISTREMENT = 'tvi3.rec';
let memAvertie = false;
const memPleine = () => {
  if (!memAvertie) {
    memAvertie = true;
    avertir('Mémoire du téléphone pleine : supprimez une ancienne journée GPS dans Séjour', true);
  }
};
// écriture dans IndexedDB refusée plus tard (elle se fait en différé) : même avertissement
surGrosErreur(memPleine);
// base fermée par le navigateur et toujours pas rouverte : la file d'attente garde la trace en cours, pas le reste
surCoupureLongue(() => {
  noterErreur('Base locale fermée par le navigateur, réouverture impossible', 'stockage.js', true, 'stockage');
  avertir('Vos journées GPS ne s’enregistrent plus : fermez puis rouvrez l’appli', true);
});
// Trace complète du jour, réécrite entière. La file d'attente n'est retirée qu'une fois la trace vraiment enregistrée :
// IndexedDB peut refuser après coup, et les derniers points n'existaient alors plus nulle part.
export function ecrireTrace() {
  if (!traceEnMemoire || traceEnMemoire.k === traceEnMemoire.a.length) return true;
  const t = traceEnMemoire,
    { d, a, k } = t,
    n = a.length,
    { ok, fini } = ecrireSuivi(cleTrace(d), JSON.stringify(a));
  if (!ok) {
    memPleine();
    return false;
  }
  derniereEcritureTrace = derniereConsolidation = Date.now();
  if (!fini) {
    supprimer(cleFile(d));
    t.k = n;
    traceAEcrire = false;
    return true;
  }
  if (ecrire(cleFile(d), { k, a: a.slice(k) })) traceAEcrire = false;
  fini.then(enregistree => {
    if (!enregistree) return; // la file reste ; nouvel essai à la prochaine consolidation
    t.k = Math.max(t.k, n);
    // des points ajoutés depuis ? la file les contient encore : on la garde
    const f = lire(cleFile(d), null);
    if (f && Array.isArray(f.a) && f.k + f.a.length <= n) supprimer(cleFile(d));
  });
  return true;
}
// les derniers points seulement : petit et synchrone, donc sûr quand la page passe en arrière-plan
export function ecrireFileTrace() {
  if (!traceEnMemoire || !traceAEcrire) return true;
  const { d, a, k } = traceEnMemoire;
  if (!ecrire(cleFile(d), { k, a: a.slice(k) })) {
    memPleine();
    return false;
  }
  traceAEcrire = false;
  derniereEcritureTrace = Date.now();
  return true;
}
// efface tout ce qui reste de la trace d'un jour (complète et file d'attente)
/** @type {(d: string) => void} */
export function supprimerTrace(d) {
  oublierTrace(d);
  supprimer(cleTrace(d));
  supprimer(cleFile(d));
}
// remet une trace supprimée par erreur, avec les points enregistrés depuis
/** @type {(d: string, points: PointTrace[]) => void} */
export function remettreTrace(d, points) {
  const vus = new Set(points.map(p => p[0])),
    tous = [...points, ...lireTrace(d).filter(p => !vus.has(p[0]))].sort((a, b) => a[0] - b[0]);
  supprimerTrace(d);
  if (!ecrire(cleTrace(d), tous)) memPleine();
}
// oublie la trace en mémoire (après suppression, import ou « Tout effacer ») : relue depuis le stockage
/** @type {(d?: string) => void} */
export function oublierTrace(d) {
  if (traceEnMemoire && (!d || traceEnMemoire.d === d)) {
    traceEnMemoire = null;
    traceAEcrire = false;
  }
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) ecrireFileTrace();
});
window.addEventListener('pagehide', ecrireFileTrace);
// trace complète + file d'attente, telles qu'elles sont enregistrées (sans la copie en mémoire)
/** @type {(d: string) => { a: PointTrace[], k: number }} */
function lireStockee(d) {
  /** @type {(s: unknown) => PointTrace[]} */
  const valides = s =>
    tableau(s).filter(p => Array.isArray(p) && p.length >= 3 && p.every(v => typeof v === 'number' && isFinite(v)));
  const base = valides(lire(cleTrace(d), []));
  const f = lire(cleFile(d), null);
  // k ne dépasse jamais la trace complète : une file orpheline (écriture interrompue) ne double rien
  if (!f || !Number.isInteger(f.k) || f.k < 0) return { a: base, k: base.length };
  const k = Math.min(f.k, base.length);
  return { a: base.slice(0, k).concat(valides(f.a)), k };
}
/** @type {(d: string) => PointTrace[]} */
export const lireTraceStockee = d => lireStockee(d).a;
/** @type {(d: string) => PointTrace[]} */
export const lireTrace = d => (traceEnMemoire && traceEnMemoire.d === d ? traceEnMemoire.a.slice() : lireStockee(d).a);
// mode économie : un point toutes les 10 s au plus. Avec 30 s, aucune piste n'était reconnue à l'arrêt de la trace.
const INTERVALLE_ECO = 10;
/** @type {(pos: GeolocationPosition) => void} */
export function ajouterPoint(pos) {
  const c = pos.coords;
  if (c.accuracy > 40) return;
  const [x, y] = projeter(c.longitude, c.latitude);
  const sec = secondesDe(pos.timestamp);
  if (
    dernierPoint &&
    ((REGLAGES.eco && sec - dernierPoint[0] < INTERVALLE_ECO) ||
      (Math.hypot(x - dernierPoint[1], y - dernierPoint[2]) * 10 < 6 && sec - dernierPoint[0] < 20))
  )
    return;
  const accuracy = Number.isFinite(c.accuracy) ? Math.round(c.accuracy) : null;
  const p = accuracy === null ? [sec, +x.toFixed(1), +y.toFixed(1)] : [sec, +x.toFixed(1), +y.toFixed(1), accuracy];
  dernierPoint = p;
  const d = aujourdhui();
  if (!traceEnMemoire || traceEnMemoire.d !== d) {
    ecrireTrace(); // changement de jour : on termine d'écrire la trace de la veille
    traceEnMemoire = { d, ...lireStockee(d) };
    derniereConsolidation = 0; // premier point de la journée : trace complète écrite tout de suite
  }
  traceEnMemoire.a.push(p);
  traceAEcrire = true;
  if (Date.now() - derniereConsolidation >= CONSOLIDATION_TRACE) ecrireTrace();
  else if (Date.now() - derniereEcritureTrace >= ECRITURE_TRACE) ecrireFileTrace();
  if (traceEnMemoire.a.length % 5 === 0) signaler('trace-en-cours');
}
