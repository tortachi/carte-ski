// @ts-check
/*
 * Navettes et train violet : arrêts, tracés, et raison pour laquelle aucun trajet n'existe (raisonSansTrajet).
 */
import { DEPART_MAX, FIN_NAVETTES, OUVERTURE } from '../base/constantes.js';
import { NAVETTES_NUIT, NUIT_VALABLE } from '../base/navettes-nuit.js';
import { enMinutes } from '../base/outils.js';
import { ajouterJours, jourDe, minutesMaintenant } from '../base/temps.js';
import { REGLAGES, remonteeParNom } from '../etat.js';
import { dijkstra } from './calcul.js';
const NIVEAU_PLURIEL = ['', 'bleues', 'rouges', 'noires'],
  NIVEAU_SINGULIER = ['', 'bleue', 'rouge', 'noire'];
/** @typedef {import('../logique/reseau.js').Reseau} Reseau */
/** Tracés des navettes, clé « départ-arrivée » ; via : arrêts traversés. @typedef {{ geo: Map<string, number[]>, via: Map<string, number[]> }} Navettes */
/**
 * @param {Reseau} G
 * @param {number[]} src
 * @param {number[]} dst
 * @param {number} t heure de départ, en minutes
 * @param {number} maxr niveau
 * @param {boolean} [demain]
 */
export function raisonSansTrajet(G, src, dst, t, maxr, demain = false) {
  if (t > OUVERTURE && dijkstra(G, src, dst, OUVERTURE, maxr, { demain }))
    return "n'est plus accessible à cette heure : remontées fermées";
  if (REGLAGES.nobus && dijkstra(G, src, dst, Math.min(t, OUVERTURE), maxr, { noBus: false, demain }))
    return "n'est pas accessible sans navette : décochez « Sans navette ni train »";
  if (REGLAGES.mode && REGLAGES.mode !== 'ski')
    return REGLAGES.mode === 'pieton'
      ? "n'est pas accessible à pied : seules les remontées ouvertes aux piétons sont utilisées (mode réglable dans « Aller à… »)"
      : "n'est pas accessible en ski de fond : seules les remontées ouvertes au ski de fond sont utilisées (mode réglable dans « Aller à… »)";
  for (let l = maxr + 1; l <= 3; l++)
    if (dijkstra(G, src, dst, OUVERTURE, l, { demain }))
      return `n'est pas accessible en restant sur les pistes ${NIVEAU_PLURIEL[maxr]} : il faut passer par une ${NIVEAU_SINGULIER[l]} (niveau réglable dans « Aller à… »)`;
  return "n'est pas accessible depuis ce point";
}
// arrêts des navettes et du train : remontée voisine, village, repère quand le village a plusieurs arrêts
/** @type {[remontee: string, village: string, repere?: string][]} */
const ARRETS = [
  ['Daille', 'La Daille', 'télécabine'],
  ['Funival', 'La Daille', 'Funival'],
  ['Olympique', "Val d'Isère", 'Olympique'],
  ['Solaise', "Val d'Isère", 'Solaise'],
  ['Fornet', 'Le Fornet'],
  ['Tufs', 'Val Claret'],
  ['Tovière', 'Tignes Le Lac'],
  ['TSD6 Chaudannes', 'Le Lavachet'],
  ['TCD10 des Boisses', 'Tignes 1800'],
  ['TCD8 des Brévières', 'Les Brévières']
];
// Tracé des navettes et du train violet le long des routes (relevé sur le plan IGN), en unités de la carte.
// Chaque ligne relie deux arrêts (remontées du bas) ; le sens inverse est déduit.
/** @type {[depart: string, arrivee: string, trace: number[]][]} */
const TRACES_NAVETTES = [
  [
    'TCD8 des Brévières',
    'TCD10 des Boisses',
    [
      555.5, 264, 554.5, 268.5, 561.5, 287, 562, 295, 556.5, 302.5, 570, 313.5, 569, 322, 563, 322.5, 561.5, 335, 569,
      340.5, 569.5, 348.5, 574, 350.5, 573.5, 354
    ]
  ],
  [
    'TCD10 des Boisses',
    'Tovière',
    [
      573.5, 354, 573, 362, 576.5, 370.5, 584, 379, 591.5, 381, 594.5, 387, 599, 387.5, 592.5, 395, 594, 408, 586.5,
      410.5, 587.5, 436, 592.5, 441.5, 592.5, 464, 613.5, 483, 614, 487.5, 601.5, 506.5, 597.5, 529.5, 590.5, 531,
      578.5, 544.5, 580, 562, 570.5, 572, 569.5, 576.5, 564.5, 579.5, 545.5, 582, 535.5, 591, 528, 591.5, 524.5, 595.5,
      522.5, 602, 509, 604.5, 484, 619, 468.5, 639.5, 468.5, 643, 444, 671, 444.5, 684, 447, 686.5
    ]
  ],
  ['Tovière', 'TSD6 Chaudannes', [447, 686.5, 447, 674.5, 444.5, 670, 462.5, 649, 467.5, 648, 474.5, 640]],
  [
    'Tovière',
    'Tufs',
    [
      447, 686.5, 438.5, 687, 434.5, 684, 419.5, 693.5, 410, 695, 388, 711.5, 388, 718, 382.5, 723.5, 382, 745.5, 394.5,
      764, 394.5, 769, 384.5, 788.5, 384.5, 822.5, 398.5, 837
    ]
  ],
  [
    'Daille',
    'Olympique',
    [888.5, 769.5, 901, 770, 936.5, 834.5, 993, 886.5, 993.5, 897.5, 989.5, 906.5, 985.5, 908.5, 985.5, 925.5]
  ],
  [
    'Olympique',
    'Fornet',
    [
      985.5, 925.5, 986, 908.5, 989, 907, 992.5, 898.5, 996.5, 898.5, 1001.5, 893.5, 1006.5, 894, 1042, 917.5, 1048.5,
      917.5, 1069.5, 926.5, 1080.5, 927, 1114, 919, 1151.5, 918.5, 1198.5, 909, 1223, 908, 1245.5, 894, 1256, 884.5,
      1261.5, 885
    ]
  ],
  ['Solaise', 'Olympique', [995, 924, 985.5, 925.5]],
  [
    'TCD10 des Boisses',
    'Funival',
    [
      573.5, 354, 573, 362.5, 576, 369.5, 584.5, 379.5, 592, 381.5, 595.5, 387.5, 612, 382, 632, 392, 639, 392.5, 647,
      387, 652, 372, 655, 379, 699.5, 421, 701.5, 429, 710.5, 440, 728.5, 484, 735, 490.5, 738.5, 499, 738.5, 511, 743,
      515.5, 743, 526, 748, 544.5, 769, 565.5, 781.5, 582.5, 781, 591, 775, 596, 774.5, 610.5, 770, 619.5, 782, 626,
      789.5, 626, 811, 646.5, 815, 646.5, 845, 677.5, 848, 687.5, 856, 696, 856, 700.5, 870, 715, 870, 719.5, 891, 746,
      896.5, 763.5, 888.5, 771.5
    ]
  ]
];
// Liaisons directes du réseau qui passent par un autre arrêt : [départ, arrivée, arrêt intermédiaire]
const NAVETTES_PAR = [['Daille', 'Fornet', 'Olympique']];
/** @type {(G: Reseau) => Navettes} */
export function reseauNavettes(G) {
  if (G.bg) return G.bg;
  const nd = (/** @type {string} */ n) => {
      const i = remonteeParNom(n);
      return i >= 0 && G.lift[i] ? G.lift[i][0] : -1;
    },
    geo = new Map(),
    via = new Map();
  /** @type {(u: number, v: number, P: number[], w?: number[]) => void} */
  const put = (u, v, P, w) => {
    const R = [];
    for (let i = P.length - 2; i >= 0; i -= 2) R.push(P[i], P[i + 1]);
    geo.set(u + '-' + v, P);
    geo.set(v + '-' + u, R);
    if (w) {
      via.set(u + '-' + v, w);
      via.set(v + '-' + u, w);
    }
  };
  for (const [A, B, P] of TRACES_NAVETTES) {
    const u = nd(A),
      v = nd(B);
    if (u < 0 || v < 0) continue;
    // extrémités exactement sur les arrêts du réseau
    put(u, v, [G.X[2 * u], G.X[2 * u + 1], ...P.slice(2, -2), G.X[2 * v], G.X[2 * v + 1]]);
  }
  for (const [A, B, M] of NAVETTES_PAR) {
    const u = nd(A),
      v = nd(B),
      m = nd(M),
      P = geo.get(u + '-' + m),
      Q = geo.get(m + '-' + v);
    if (P && Q) put(u, v, [...P, ...Q.slice(2)], [m]);
  }
  return (G.bg = { geo, via });
}
// Points du trajet d'une navette ou du train entre deux arrêts (ligne droite si le tracé manque)
/** @type {(G: Reseau, a: number, b: number) => number[]} */
export const traceNavette = (G, a, b) =>
  reseauNavettes(G).geo.get(a + '-' + b) || [G.X[2 * a], G.X[2 * a + 1], G.X[2 * b], G.X[2 * b + 1]];
// Chaque liaison une fois (sens inverse exclu) : tracé et nœuds des deux arrêts, pour le calque « Transports »
/** @type {(G: Reseau) => { pts: number[], u: number, v: number }[]} */
export function lignesNavettes(G) {
  const { geo } = reseauNavettes(G),
    lignes = [];
  for (const [cle, pts] of geo) {
    const [u, v] = cle.split('-').map(Number);
    if (u < v) lignes.push({ pts, u, v });
  }
  return lignes;
}
// Arrêts du réseau de navettes : nœud, position sur la carte, nom de l'arrêt (ARRETS)
/** @type {(G: Reseau) => { n: number, x: number, y: number, nom: string }[]} */
export function arretsNavettes(G) {
  const arrets = [];
  for (const [l, village, repere] of ARRETS) {
    const i = remonteeParNom(l);
    if (i < 0 || !G.lift[i]) continue;
    const n = G.lift[i][0];
    arrets.push({ n, x: G.X[2 * n], y: G.X[2 * n + 1], nom: repere ? `${village} (${repere})` : village });
  }
  return arrets;
}
// Nom d'un arrêt à partir de son nœud (vide si ce n'est pas un arrêt)
/** @type {(G: Reseau, n: number) => string} */
export function libelleArret(G, n) {
  return arretsNavettes(G).find(a => a.n === n)?.nom || '';
}
/** @type {(G: Reseau, n: number) => string} */
export function nomArret(G, n) {
  for (const [l, v] of ARRETS) {
    const i = remonteeParNom(l);
    if (i >= 0 && G.lift[i] && G.lift[i][0] === n) return v;
  }
  return '';
}
// Avant cette heure, la nuit de la veille n'est pas finie (navettes jusqu'à 6 h)
export const FIN_NUIT = 360;
// Heure pour un trajet de nuit : après minuit, le service de la veille continue (0 h 30 = 24 h 30)
export const minutesSoir = () => minutesMaintenant() + (minutesMaintenant() < FIN_NUIT ? 1440 : 0);
// Trop tard pour prendre les remontées : on se déplace en navette ou en train
export const estSoir = () => minutesSoir() > DEPART_MAX;
// Options d'un trajet du soir partant à m : navettes et train permis, et plus de piste une heure après la fermeture
// (dameuses) ; depuis la position GPS (on peut encore être en haut), plus de piste après 19 h (nuit)
/** @type {(G: Reseau, gps: boolean, m?: number) => import('./calcul.js').OptionsTrajet} */
export const optionsSoir = (G, gps, m = minutesSoir()) => ({
  noBus: false,
  nuit: horairesNuit(G, m),
  sansPiste: m > (gps ? FIN_NAVETTES : enMinutes(REGLAGES.close) + 60)
});
// Retour en navette le soir, sans piste ni remontée (dès 19 h, ou maintenant s'il est plus tard) : s'il existe, l'heure
// limite des remontées ne presse pas. null sinon.
/** @type {(G: Reseau, src: number[], dst: number[]) => import('../logique/itineraire.js').Trajet | null} */
export const retourDeNuit = (G, src, dst) => {
  const m = Math.max(minutesSoir(), FIN_NAVETTES + 1);
  return dijkstra(G, src, dst, m, 1, optionsSoir(G, true, m));
};
// Horaires du soir (js/base/navettes-nuit.js) pour un départ à m minutes, rangés par arête du réseau. Au-delà de
// 24 h (m ≥ 1440), c'est encore le service de la veille. null hors des dates connues.
/** @type {(G: Reseau, m: number) => import('../logique/itineraire.js').NavettesNuit | null} */
export function horairesNuit(G, m) {
  const jour = m >= 1440 ? ajouterJours(jourDe(), -1) : jourDe();
  if (jour < NUIT_VALABLE.du || jour > NUIT_VALABLE.au) return null;
  const weekend = [0, 6].includes(new Date(jour + 'T12:00:00Z').getUTCDay()),
    /** @type {import('../logique/itineraire.js').NavettesNuit} */
    nuit = new Map(),
    noeud = (/** @type {string} */ n) => G.lift[remonteeParNom(n)]?.[0] ?? -1;
  for (const l of NAVETTES_NUIT) {
    const u = noeud(l.de),
      v = noeud(l.a),
      departs = (weekend && l.weekend) || l.semaine;
    if (u < 0 || v < 0) continue;
    for (let j = G.off[u]; j < G.off[u + 1]; j++) if (G.ty[j] === 4 && G.to[j] === v) nuit.set(j, { ...l, departs });
  }
  return nuit;
}
