// @ts-check
/*
 * Guidage repris à la réouverture : iOS ferme l'appli en arrière-plan (appel, photo, mémoire), et le guidage était perdu.
 * Gardé dans tvi3.guidage, avec le point où l'on en était ; effacé dès que le guidage s'arrête.
 */
import { ecouter } from '../base/evenements.js';
import { avertir, GPS_DISPONIBLE, objet, tableau } from '../base/outils.js';
import { ecrire, lire, supprimer } from '../base/stockage.js';
import { DECALAGE_ESSAI } from '../base/temps.js';
import { GUIDAGE } from '../etat.js';
import { reseauOuNul } from '../trajet/calcul.js';
import { afficherTrajet, TRAJET, VUE_TRAJET } from '../trajet/trace.js';
import { demarrerGuidage } from './guidage.js';
/** @typedef {import('../logique/marche.js').Noeuds} Noeuds */
/** @typedef {import('../logique/reseau.js').Reseau} Reseau */
const CLE = 'tvi3.guidage',
  AGE_MAX = 30 * 60e3, // au-delà, on est sûrement ailleurs
  RYTHME = 30e3; // entre deux enregistrements, tant que l'appli reste ouverte
/** @type {(pts: unknown) => boolean} */
const trace = pts => Array.isArray(pts) && pts.length > 1 && pts.every(Number.isFinite);
let dernier = 0;
/** @type {import('../etat.js').Guidage | null} */
let suivi = null;
/** Le réseau a pu changer avec une mise à jour : ses numéros de nœuds ne valent plus rien. @type {(G: Reseau) => string} */
const signature = G => G.N + '_' + G.ty.length;
let reseauVu = '';
/** Les nœuds d'arrivée portent aussi la marche finale, que JSON oublierait. @type {(d: Noeuds) => any} */
const emballer = d => ({
  noeuds: [...d],
  marche: d.marche && [...d.marche],
  vers: d.vers && [...d.vers],
  point: d.point,
  village: d.village
});
/** @type {(x: any) => Noeuds} */
const deballer = ({ noeuds, marche, vers, point, village }) =>
  Object.assign([...noeuds], {
    ...(marche && { marche: new Map(marche) }),
    ...(vers && { vers: new Map(vers) }),
    ...(point && { point }),
    village
  });
function garder() {
  const g = GUIDAGE;
  if (!g || g.endT) return;
  dernier = Date.now();
  const { dst, ...opt } = g.opt;
  ecrire(CLE, {
    t: dernier,
    steps: g.steps,
    opt,
    dst: dst && reseauVu ? emballer(dst) : null,
    reseau: reseauVu,
    rendu: { i: g.i, rendu: g.rendu, vu: g.vu },
    titre: VUE_TRAJET?.title ?? 'Trajet en cours',
    segs: (TRAJET?.segs ?? []).map(s => ({ pts: [...s], bus: !!s.bus }))
  });
}
ecouter('position', () => {
  if (!GUIDAGE) return;
  if (GUIDAGE !== suivi) {
    // nouveau guidage : le réseau est déjà chargé, il a servi à le calculer
    suivi = GUIDAGE;
    dernier = 0;
    reseauOuNul().then(G => {
      reseauVu = G ? signature(G) : '';
      garder();
    });
  } else if (Date.now() - dernier > RYTHME) garder();
});
document.addEventListener('visibilitychange', () => document.hidden && garder());
window.addEventListener('pagehide', garder);
ecouter('guidage-fin', () => supprimer(CLE));
/** Au démarrage : le guidage en cours il y a moins de 30 min reprend où il en était. @returns {void} */
export function reprendreGuidage() {
  const x = objet(lire(CLE, null));
  if (!x.t) return;
  const steps = tableau(x.steps).filter(s => s && typeof s.lab === 'string' && Number.isFinite(s.sec) && trace(s.pts)),
    age = Date.now() - x.t;
  if (!GPS_DISPONIBLE || DECALAGE_ESSAI || !steps.length || !(age >= 0 && age < AGE_MAX)) return void supprimer(CLE);
  afficherTrajet({
    title: String(x.titre),
    sub: 'Guidage repris',
    segs: tableau(x.segs)
      .filter(s => trace(s?.pts))
      .map(s => Object.assign([...s.pts], { bus: !!s.bus })),
    steps,
    num: true
  });
  demarrerGuidage(steps, objet(x.opt));
  const g = GUIDAGE;
  if (!g) return;
  const { i, rendu, vu } = objet(x.rendu);
  if (i >= 0 && i < g.cum.length) Object.assign(g, { i, rendu, vu });
  avertir('Guidage repris après la réouverture de l’appli');
  // l'arrivée permet de recalculer un trajet si l'on s'écarte
  if (x.dst)
    reseauOuNul().then(G => {
      if (G && signature(G) === x.reseau) g.opt.dst = deballer(x.dst);
    });
}
