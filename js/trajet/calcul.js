// @ts-check
/*
 * Calcul de trajet côté appli : chargement du réseau (graph.json), et appels aux calculs de js/logique/
 * avec les données de l'appli (pistes, remontées, réglages). Heure limite pour rentrer (dernierDepart).
 */
import { DEPART_MAX, FIN_NAVETTES, OUVERTURE } from '../base/constantes.js';
import { afficherErreur, enMinutes, EST_IOS, html } from '../base/outils.js';
import { jourDe, minutesMaintenant } from '../base/temps.js';
import { segmentPrincipal } from '../carte/geometrie.js';
import { DERNIERE_POSITION, MA_POSITION, parId, PISTES, REGLAGES, REMONTEES, trouverElement } from '../etat.js';
import { detourParRemontee } from '../logique/detour.js';
import { margesRemontees } from '../logique/marges.js';
import { plusCourtChemin, retourPossible, TRAIN_VIOLET } from '../logique/itineraire.js';
import { horairesNavettes } from './horaires.js';
import { masqueDemain, masqueOuvertures, scenarioVent, signatureOuvertures } from '../ouvertures/etat-ouvertures.js';
import { marcheVillage, mieuxAPied, noeudsAPied, noeudsAutourDuVillage } from '../logique/marche.js';
import { compacterReseau, noeudProche, noeudsVillage, reparerReseau } from '../logique/reseau.js';
/* ================= Itinéraire (graphe + Dijkstra) ================= */
/** @typedef {import('../logique/reseau.js').Reseau} Reseau */
/** @typedef {import('../logique/itineraire.js').Trajet} Trajet */
/** Options de plusCourtChemin, plus demain : sans les fermetures du jour. @typedef {{ full?: boolean, noBus?: boolean, noTrain?: boolean, sansPiste?: boolean, navettes?: import('../logique/itineraire.js').HorairesNavettes | null, vent?: any, demain?: boolean, gout?: import('../logique/gouts.js').Gout, evites?: import('../logique/gouts.js').Evites | null }} OptionsTrajet */
/** @type {Reseau | null} */
export let RESEAU = null;
/** @type {Promise<Reseau> | null} */
let chargementReseau = null;
/** @type {() => Promise<Reseau>} */
export function reseau() {
  if (RESEAU) return Promise.resolve(RESEAU);
  if (!chargementReseau)
    chargementReseau = fetch('graph.json', { signal: AbortSignal.timeout(30e3) })
      .then(r => {
        if (!r.ok) throw new Error('graph');
        return r.json();
      })
      .then(g => (RESEAU = compacterReseau(reparerReseau(g, PISTES, REMONTEES))))
      .catch(e => {
        chargementReseau = null;
        throw e;
      });
  return chargementReseau;
}
/** @type {() => Promise<Reseau | null>} */
export const reseauOuNul = () => reseau().catch(() => /** @type {null} */ (null));
// Points d'où un retour à la maison existe à ce niveau (remontées et navettes comprises, sans tenir compte des horaires)
/**
 * @param {Reseau} G
 * @param {number} lvl
 */
export function noeudsRetour(G, lvl, demain = false) {
  G.ret = G.ret || {};
  const kk = [lvl, REGLAGES.home, !!REGLAGES.nobus, REGLAGES.mode || 'ski', demain, signatureOuvertures()].join('|');
  // une remontée qui ferme ou rouvre change les points d'où l'on peut rentrer : on ne garde que la dernière liste
  if (G.retSig !== signatureOuvertures()) {
    G.ret = {};
    G.retSig = signatureOuvertures();
  }
  return (G.ret[kk] ||= retourPossible(G, donnees(demain), lvl, noeudsDuLieu(G, 'home:')));
}
// Niveau minimal pour rentrer depuis un point (4 = impossible même en noir)
/** @type {(G: Reseau, n: number, demain?: boolean) => number} */
export const niveauRetour = (G, n, demain) => {
  for (const l of [1, 2, 3]) if (noeudsRetour(G, l, demain)[n]) return l;
  return 4;
};
export const boutonLocaliser = (cls = 'btn ghost') =>
  EST_IOS ? html`<a class="ibtn jcenter nodeco ${cls}" href="findmy://">Où est l'autre ? (Localiser)</a>` : '';
/** @type {(zone: any, relancer: () => void) => any} */
export const reseauAbsent = (zone, relancer) =>
  afficherErreur(
    zone,
    "Le calcul de trajet n'a pas pu se charger",
    "Il se télécharge une seule fois : connectez-vous au réseau, puis réessayez. La carte et l'écran SOS restent utilisables.",
    relancer
  );
// Les calculs eux-mêmes sont dans js/logique/ (sans état global, testés dans Node) ; ici, on leur passe les
// données de l'appli. opt.full : renvoie toutes les durées (arbre depuis src) ; opt.noBus : sans navette ni
// train (par défaut, le réglage « Sans navette ni train ») ; opt.noTrain : sans le train violet.
// ouv : ouvertures réelles et signalements (js/ouvertures/), null sans information ; pour un trajet de demain
// (opt.demain), pas les fermetures de ce soir
/** @type {(demain?: boolean) => import('../logique/itineraire.js').Donnees} */
const donnees = demain => ({
  pistes: PISTES,
  remontees: REMONTEES,
  reglages: REGLAGES,
  ouv: demain ? masqueDemain() : masqueOuvertures()
});
/** @type {(G: Reseau, R: Trajet, demain?: boolean) => import('../logique/marges.js').Marge[]} */
export const margesTrajet = (G, R, demain) => margesRemontees(G, R, donnees(demain));
// Le soir, un départ plus tôt que l'heure actuelle est pour le lendemain matin
/** @type {(dep: number) => boolean} */
export const departDemain = dep => dep < minutesMaintenant() - 15 && minutesMaintenant() > DEPART_MAX;
// horaires des navettes du jour, sauf si l'appelant donne les siens (jusque dans la nuit)
/** @type {(G: Reseau, dep: number, opt?: OptionsTrajet) => OptionsTrajet} */
const avecNavettes = (G, dep, opt) => ({ navettes: horairesNavettes(G, dep, opt?.demain, true), ...opt });
/** @typedef {import('../logique/marche.js').Noeuds} Noeuds */
/** @type {(G: Reseau, src: Noeuds, dst: Noeuds, dep: number, maxr: number, opt?: OptionsTrajet) => Trajet | null} */
export const dijkstra = (G, src, dst, dep, maxr, opt) =>
  ouAPied(
    G,
    src,
    dst,
    dep,
    !!opt?.sansPiste,
    plusCourtChemin(G, donnees(opt && opt.demain), src, dst, dep, maxr, avecNavettes(G, dep, opt))
  );
const DETOUR_MAX = 30 * 60; // « Plus de descente » : temps ajouté au plus (secondes)
// Trajet selon une préférence (opt.gout) ; sans elle, ou si elle n'aboutit pas, le plus rapide
/** @type {typeof dijkstra} */
export function trajetPrefere(G, src, dst, dep, maxr, opt = {}) {
  const rapide = dijkstra(G, src, dst, dep, maxr, { ...opt, gout: 'rapide' });
  if (!rapide?.path.length || !opt.gout || opt.gout === 'rapide') return rapide;
  // une préférence fait partir vers une remontée qui ferme entre-temps : le plus rapide passe, lui
  const R = dijkstra(G, src, dst, dep, maxr, opt) ?? rapide,
    tempsMax = rapide.t + DETOUR_MAX;
  if (opt.gout !== 'descente' || R.t > tempsMax) return R;
  /** @type {OptionsTrajet} */
  const o = { navettes: horairesNavettes(G, dep, opt.demain, true), ...opt };
  return detourParRemontee(G, R, src, dst, durees(G, src, dep, maxr, o), tempsMax, (a, b, m) =>
    plusCourtChemin(G, donnees(opt.demain), a, b, m, maxr, o)
  );
}
// Dans un village, tout à pied quand c'est aussi court que R
/** @type {(G: Reseau, src: Noeuds, dst: Noeuds, dep: number, soir: boolean, R: Trajet | null) => Trajet | null} */
function ouAPied(G, src, dst, dep, soir, R) {
  const a = src.point,
    b = dst.point,
    sec = a && b && (dst.village || soir) ? marcheVillage(G, a, b) : null;
  if (!a || !b || sec === null || (R?.path.length && !mieuxAPied(sec, R.t))) return R;
  // sans passer par le réseau (ou par un seul nœud) : une seule marche, la plus courte des deux
  const direct = R && !R.path.length ? Math.min(sec, R.t) : sec,
    apres = { sec: direct, pts: [a.x, a.y, b.x, b.y] };
  return { t: direct, path: [], dep, dist: new Float64Array(G.N), fin: dst[0], marche: { avant: null, apres } };
}
// durées (secondes) depuis src vers chaque nœud du réseau, Infinity s'il est hors d'atteinte
/** Arrivées dans chaque village, gardées par réseau. @type {WeakMap<Reseau, Map<string, Noeuds>>} */
const arrivees = new WeakMap();
/** @type {(G: Reseau, village: string) => Noeuds} */
function arriveeVillage(G, village) {
  const memo = arrivees.get(G) ?? new Map();
  arrivees.set(G, memo);
  if (!memo.has(village)) memo.set(village, noeudsAutourDuVillage(G, noeudsVillage(G, REMONTEES, village)));
  return memo.get(village);
}
/** @type {(G: Reseau, src: Noeuds, dep: number, maxr: number, opt?: OptionsTrajet) => Float64Array} */
export const durees = (G, src, dep, maxr, opt) =>
  plusCourtChemin(G, donnees(), src, [], dep, maxr, { navettes: horairesNavettes(G, dep), ...opt, full: true });
// le même calcul sans tenir compte des ouvertures : pour dire « évite Tovière (fermée) · +12 min »
/** @type {typeof dijkstra} */
export const dijkstraSansOuvertures = (G, src, dst, dep, maxr, opt) =>
  plusCourtChemin(G, { ...donnees(), ouv: null }, src, dst, dep, maxr, avecNavettes(G, dep, opt));
// Les heures limites ne dépendent que du lieu, du niveau et des réglages : gardées en mémoire, l'alerte de
// retour (une fois par minute pendant le suivi GPS) ne refait pas ses ~20 calculs tant qu'on ne bouge pas.
/** @type {{ G: Reseau | null, m: Map<string, (number | null)[]> }} */
export const departsMemo = { G: null, m: new Map() };
// Avec un risque de vent fort (js/ouvertures/etat-ouvertures.js, scenarioVent), deux heures de plus :
// skiVent et busVent, les mêmes heures si les remontées exposées ferment avec le vent (null : pas plus tôt
// que l’heure normale ; -1 : plus de retour possible dans ce scénario).
/** @type {(G: Reseau, src: Noeuds, dst: Noeuds, lvl: number) => (import('../logique/retour.js').HeuresLimites & { busVent: number | null }) | null} */
export function dernierDepart(G, src, dst, lvl) {
  // H0 : plus rien ne roule (remontées, navettes, train). Un trajet qui existe encore à cette heure-là se fait donc
  // à skis seulement. Avant, « fermeture + 150 min » : avec une fermeture réglée à 16:30 ou plus tôt, les navettes
  // roulaient encore, et un retour en navette passait pour un retour à skis sans heure limite.
  const H0 = 1 + Math.max(enMinutes(REGLAGES.close), enMinutes(REGLAGES.link), FIN_NAVETTES, ...TRAIN_VIOLET.flat()),
    vent = scenarioVent();
  const kk = [
    src,
    src.point && Math.round(src.point.x / 5) + '_' + Math.round(src.point.y / 5), // à 50 m près
    dst,
    lvl,
    REGLAGES.close,
    REGLAGES.link,
    REGLAGES.tard,
    REGLAGES.mode || 'ski',
    REGLAGES.nobus,
    REGLAGES.pace,
    REGLAGES.wait,
    signatureOuvertures(),
    jourDe(),
    vent ? vent.des : ''
  ].join('|');
  if (departsMemo.G !== G) departsMemo.m.clear();
  departsMemo.G = G;
  let ab = departsMemo.m.get(kk);
  // a : sans le train violet (selon le réglage pour les navettes) ; b : plan B, navettes et train permis
  /** @type {(opt: OptionsTrajet) => number | null} */
  const f = opt => {
    let lo = OUVERTURE,
      hi = H0;
    if (!dijkstra(G, src, dst, lo, lvl, opt)) return null;
    if (dijkstra(G, src, dst, hi, lvl, opt)) return hi;
    while (hi - lo > 2) {
      const m = (lo + hi) >> 1;
      dijkstra(G, src, dst, m, lvl, opt) ? (lo = m) : (hi = m);
    }
    return lo;
  };
  if (!ab) {
    ab = [f({ noTrain: true }), f({ noBus: false })];
    if (vent) ab.push(f({ noTrain: true, vent }), f({ noBus: false, vent }));
    if (departsMemo.m.size > 50) departsMemo.m.clear();
    departsMemo.m.set(kk, ab);
  }
  const [a, b, aV, bV] = ab;
  if (a === null && b === null) return null;
  const free = a === H0;
  // retour à skis : durée de ce trajet-là, pas celle d'un trajet en remontée ou en navette, plus rapide à cette heure
  const dep = free ? H0 : a !== null ? Math.min(a, minutesMaintenant()) : OUVERTURE,
    R = dijkstra(G, src, dst, dep, lvl, { noTrain: true });
  return {
    ski: a !== null && !free ? a - 5 : null,
    free,
    skiT: R ? R.t : 0,
    bus: b !== null && b !== H0 && !free ? b - 5 : null,
    // scénario vent : heure plus tôt que l'heure normale, sinon rien à signaler (null)
    skiVent: vent && aV !== undefined && aV !== a ? (aV === null ? -1 : aV - 5) : null,
    busVent: vent && bV !== undefined && bV !== b ? (bV === null ? -1 : bV - 5) : null
  };
}
// Lieux de data.json relevés dans les villages seulement (docs/donnees.md)
const DANS_LES_VILLAGES = ['sante', 'loc', 'com', 'dab', 'stat', 'util'];
export const auVillage = (/** @type {import('../etat.js').Element} */ o) => !!o.vil || DANS_LES_VILLAGES.includes(o.t);
// depart : le trajet part de ce lieu (pas de remontée à pied au départ, voir noeudsDepart)
/**
 * @param {Reseau} G
 * @param {string} v valeur d'une liste De / À : « v:… », « gps: », « xy:… »
 * @param {boolean} [depart]
 * @returns {Noeuds}
 */
export function noeudsDuLieu(G, v, depart = false) {
  if (!v) return [];
  const [t, a] = [v.slice(0, v.indexOf(':')), v.slice(v.indexOf(':') + 1)];
  if (t === 'home') return noeudsDuLieu(G, 'v:' + REGLAGES.home);
  if (t === 'gps') {
    // la position fraîche, sinon la dernière connue
    const P = MA_POSITION || DERNIERE_POSITION;
    return P ? noeudsAPied(G, P, { depart }) : [];
  }
  if (t === 'v') return depart ? noeudsVillage(G, REMONTEES, a) : arriveeVillage(G, a);
  if (t === 'lt' || t === 'lb') {
    // rang de la remontée, ou son identifiant dans une journée gardée (trajet/journee-donnees.js)
    const L = G.lift[parId[a]?.i ?? +a];
    return L ? [L[t === 'lt' ? 1 : 0]] : [];
  }
  if (t === 'xy') {
    const [x, y] = a.split(',').map(Number);
    return noeudsAPied(G, { x, y }, { depart });
  }
  if (t === 'pt' || t === 'pb') {
    const p = parId[a];
    if (!p || p.k !== 'p') return [];
    const s = segmentPrincipal(p);
    return [t === 'pt' ? noeudProche(G, s[0], s[1]) : noeudProche(G, s[s.length - 2], s[s.length - 1])];
  }
  if (t === 'o' || t === 'm') {
    const o = trouverElement(a);
    return o && isFinite(o.x) ? noeudsAPied(G, { x: o.x, y: o.y }, { depart, village: auVillage(o) }) : [];
  }
  return [];
}
