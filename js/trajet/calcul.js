/*
 * Calcul de trajet côté appli : chargement du réseau (graph.json), et appels aux calculs de js/logique/
 * avec les données de l'appli (pistes, remontées, réglages). Heure limite pour rentrer (latestDep).
 */
import { OPEN } from '../base/constantes.js';
import { html, IOS, raw, toMin } from '../base/outils.js';
import { nowMin } from '../base/temps.js';
import { mainSeg } from '../carte/geometrie.js';
import { byId, findItem, LI, ME, PI, ST } from '../etat.js';
import { plusCourtChemin, retourPossible } from '../logique/itineraire.js';
import { compacterReseau, near, nearK, nearOn, noeudsVillage, reparerReseau } from '../logique/reseau.js';
/* ================= Itinéraire (graphe + Dijkstra) ================= */
export let GR8 = null,
  grP = null;
export function graph() {
  if (GR8) return Promise.resolve(GR8);
  if (!grP)
    grP = fetch('graph.json')
      .then(r => {
        if (!r.ok) throw new Error('graph');
        return r.json();
      })
      .then(g => (GR8 = compacterReseau(reparerReseau(g, PI, LI))))
      .catch(e => {
        grP = null;
        throw e;
      });
  return grP;
}
export const graphOr = () => graph().catch(() => null);
// Points d'où un retour à la maison existe à ce niveau (remontées et navettes comprises, sans tenir compte des horaires)
export function retSet(G, lvl) {
  G.ret = G.ret || {};
  const kk = lvl + '|' + ST.home + '|' + !!ST.nobus;
  return (G.ret[kk] ||= retourPossible(G, donnees(), lvl, placeNodes(G, 'home:')));
}
// Niveau minimal pour rentrer depuis un point (4 = impossible même en noir)
export const retLvl = (G, n) => {
  for (const l of [1, 2, 3]) if (retSet(G, l)[n]) return l;
  return 4;
};
export const findMy = (cls = 'btn ghost') =>
  IOS ? html`<a class="ibtn jcenter nodeco ${cls}" href="findmy://">Où est l'autre ? (Localiser)</a>` : '';
export function pisteBot(G, pi) {
  G.bot = G.bot || {};
  if (G.bot[pi] === undefined) {
    const s = mainSeg(PI[pi]);
    G.bot[pi] = nearOn(G, pi, s[s.length - 2], s[s.length - 1]);
  }
  return G.bot[pi];
}
export const NOGR = raw(
  '<div class="warn">Le calcul de trajet n\'a pas pu se charger. Reconnectez-vous une fois au réseau puis réessayez.</div>'
);
// Les calculs eux-mêmes sont dans js/logique/ (sans état global, testés dans Node) ; ici, on leur passe les
// données de l'appli. opt.full : renvoie toutes les durées (arbre depuis src) ; opt.noBus : sans navette ni
// train (par défaut, le réglage « Sans navette ni train ») ; opt.noTrain : sans le train violet.
const donnees = () => ({ pistes: PI, remontees: LI, reglages: ST });
export const dijkstra = (G, src, dst, dep, maxr, opt) => plusCourtChemin(G, donnees(), src, dst, dep, maxr, opt);
// Les heures limites ne dépendent que du lieu, du niveau et des réglages : gardées en mémoire, l'alerte de
// retour (une fois par minute pendant le suivi GPS) ne refait pas ses ~20 calculs tant qu'on ne bouge pas.
export const depMemo = { G: null, m: new Map() };
export function latestDep(G, src, dst, lvl) {
  const H0 = toMin(ST.close) + 150;
  const kk = [src, dst, lvl, ST.close, ST.link, ST.nobus, ST.pace, ST.wait].join('|');
  if (depMemo.G !== G) depMemo.m.clear();
  depMemo.G = G;
  let ab = depMemo.m.get(kk);
  // a : sans le train violet (selon le réglage pour les navettes) ; b : plan B, navettes et train permis
  const f = opt => {
    let lo = OPEN,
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
    if (depMemo.m.size > 50) depMemo.m.clear();
    depMemo.m.set(kk, ab);
  }
  const [a, b] = ab;
  if (a === null && b === null) return null;
  const R = dijkstra(G, src, dst, a !== null ? Math.min(a, nowMin()) : OPEN, lvl, { noTrain: true });
  const free = a === H0;
  return {
    ski: a !== null && !free ? a - 5 : null,
    free,
    skiT: R ? R.t : 0,
    bus: b !== null && b !== H0 && !free ? b - 5 : null
  };
}
export function placeNodes(G, v) {
  if (!v) return [];
  const [t, a] = [v.slice(0, v.indexOf(':')), v.slice(v.indexOf(':') + 1)];
  if (t === 'home') return placeNodes(G, 'v:' + ST.home);
  if (t === 'gps') return ME ? nearK(G, ME.x, ME.y) : [];
  if (t === 'v') return noeudsVillage(G, LI, a);
  if (t === 'lt' || t === 'lb') {
    const L = G.lift[+a];
    return L ? [L[t === 'lt' ? 1 : 0]] : [];
  }
  if (t === 'xy') {
    const [x, y] = a.split(',').map(Number);
    return nearK(G, x, y);
  }
  if (t === 'pt' || t === 'pb') {
    const p = byId[a];
    if (!p || p.k !== 'p') return [];
    const s = mainSeg(p);
    return [t === 'pt' ? near(G, s[0], s[1]) : near(G, s[s.length - 2], s[s.length - 1])];
  }
  if (t === 'o' || t === 'm') {
    const o = findItem(a);
    return o ? [near(G, o.x, o.y)] : [];
  }
  return [];
}
