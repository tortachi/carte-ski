/*
 * Trace du jour : stockage par lots (trace complète et file d'attente dans le téléphone), points ajoutés
 * à chaque position GPS, effacement. Le suivi (position, guidage) est dans suivi.js.
 */
import { projeter } from '../base/constantes.js';
import { signaler } from '../base/evenements.js';
import { avertir, tableau } from '../base/outils.js';
import { ecrire, lire, supprimer, surGrosErreur } from '../base/stockage.js';
import { aujourdhui, secondesDe } from '../base/temps.js';
import { REGLAGES } from '../etat.js';

let dernierPoint = null;
export const reinitialiserDernierPoint = () => (dernierPoint = null);

const cleTrace = d => 'tvi3.trk.' + d;
/* Trace du jour en cours d'enregistrement : gardée en mémoire et écrite dans le stockage par lots
 * (au plus toutes les 30 s, et dès que l'appli passe en arrière-plan ou s'arrête). Réécrire toute la
 * trace à chaque position, comme avant, coûtait de plus en plus cher au fil de la journée (batterie). */
// Deux écritures : la file tvi3.trkq.AAAA-MM-JJ = { k, a } (k = points déjà dans la trace complète, a = les suivants),
// petite, écrite toutes les 15 s dans localStorage (synchrone : elle part même si la page se ferme) ; la trace
// complète tvi3.trk.AAAA-MM-JJ, qui pèse plus lourd, n'est réécrite entière que toutes les 5 min.
const cleFile = d => 'tvi3.trkq.' + d;
let traceEnMemoire = null, // { d: jour, a: points, k: points déjà dans la trace complète }
  traceAEcrire = false,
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
// trace complète du jour, réécrite entière ; la file d'attente est alors retirée
export function ecrireTrace() {
  if (!traceEnMemoire || traceEnMemoire.k === traceEnMemoire.a.length) return true;
  const { d, a } = traceEnMemoire;
  if (!ecrire(cleTrace(d), a)) {
    memPleine();
    return false;
  }
  supprimer(cleFile(d));
  traceEnMemoire.k = a.length;
  traceAEcrire = false;
  derniereEcritureTrace = derniereConsolidation = Date.now();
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
export function supprimerTrace(d) {
  oublierTrace(d);
  supprimer(cleTrace(d));
  supprimer(cleFile(d));
}
// après un import : la file de ce jour ne doit plus s'ajouter à la trace importée
export function supprimerFileTrace(d) {
  supprimer(cleFile(d));
}
// oublie la trace en mémoire (après suppression, import ou « Tout effacer ») : relue depuis le stockage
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
function lireStockee(d) {
  const valides = s =>
    tableau(s).filter(p => Array.isArray(p) && p.length >= 3 && p.every(v => typeof v === 'number' && isFinite(v)));
  const base = valides(lire(cleTrace(d), []));
  const f = lire(cleFile(d), null);
  // k ne dépasse jamais la trace complète : une file orpheline (écriture interrompue) ne double rien
  if (!f || !Number.isInteger(f.k) || f.k < 0) return { a: base, k: base.length };
  const k = Math.min(f.k, base.length);
  return { a: base.slice(0, k).concat(valides(f.a)), k };
}
export const lireTraceStockee = d => lireStockee(d).a;
export const lireTrace = d => (traceEnMemoire && traceEnMemoire.d === d ? traceEnMemoire.a.slice() : lireStockee(d).a);
export function ajouterPoint(pos) {
  const c = pos.coords;
  if (c.accuracy > 40) return;
  const [x, y] = projeter(c.longitude, c.latitude);
  const sec = secondesDe(pos.timestamp);
  if (
    dernierPoint &&
    ((REGLAGES.eco && sec - dernierPoint[0] < 30) ||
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
