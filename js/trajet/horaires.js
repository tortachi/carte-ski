// @ts-check
/*
 * Horaires des navettes (js/base/horaires-navettes.js) prêts pour le calcul de trajet, et ce qui change le soir et
 * tôt le matin, quand les remontées sont fermées.
 */
import { DEPART_MAX, FIN_NAVETTES, OUVERTURE } from '../base/constantes.js';
import { NAVETTES, NAVETTES_VALABLES } from '../base/horaires-navettes.js';
import { enMinutes } from '../base/outils.js';
import { ajouterJours, jourDe, minutesMaintenant } from '../base/temps.js';
import { REGLAGES, remonteeParNom } from '../etat.js';
/** @typedef {import('../logique/reseau.js').Reseau} Reseau */
/** @typedef {import('../logique/itineraire.js').HorairesNavettes} HorairesNavettes */
// Avant cette heure, la nuit de la veille n'est pas finie (navettes jusqu'à 6 h)
const FIN_NUIT = 360;
// Heure pour un trajet immédiat : après minuit, le service de la veille continue (0 h 30 = 24 h 30)
export const minutesSoir = () => minutesMaintenant() + (minutesMaintenant() < FIN_NUIT ? 1440 : 0);
// Trop tard pour prendre les remontées : on se déplace en navette ou en train
export const estSoir = () => minutesSoir() > DEPART_MAX;
// Avant l'ouverture ou après la fermeture : ni piste ni remontée
export const remonteesFermees = () => estSoir() || minutesMaintenant() < OUVERTURE;
// Options d'un trajet partant à m quand les remontées sont fermées : navettes et train permis, et pas de piste avant
// l'ouverture ni une heure après la fermeture (dameuses) ; depuis la position GPS (on peut encore être en haut), plus de
// piste après 19 h (nuit)
/** @type {(G: Reseau, gps: boolean, m?: number) => import('./calcul.js').OptionsTrajet} */
export const optionsSoir = (G, gps, m = minutesSoir()) => ({
  noBus: false,
  navettes: horairesNavettes(G, m),
  sansPiste: m < OUVERTURE || m > (gps ? FIN_NAVETTES : enMinutes(REGLAGES.close) + 60)
});
/** Gardés en mémoire par réseau : « jour|journee ». @type {WeakMap<Reseau, Map<string, HorairesNavettes>>} */
const gardes = new WeakMap();
// Horaires par arête du réseau, pour un départ à m minutes (au-delà de 24 h, m ≥ 1440, c'est encore le service de la
// veille). demain : ceux du lendemain ; journee : sans les départs après 19 h (les heures limites du retour supposent
// qu'alors plus rien ne roule). null hors des dates connues : le calcul garde une durée moyenne.
/** @type {(G: Reseau, m: number, demain?: boolean, journee?: boolean) => HorairesNavettes | null} */
export function horairesNavettes(G, m, demain = false, journee = false) {
  const jour = ajouterJours(jourDe(), demain ? 1 : m >= 1440 ? -1 : 0);
  if (jour < NAVETTES_VALABLES.du || jour > NAVETTES_VALABLES.au) return null;
  const cle = jour + '|' + journee,
    memo = gardes.get(G) ?? new Map();
  gardes.set(G, memo);
  if (!memo.has(cle)) memo.set(cle, parArete(G, jour, journee ? FIN_NAVETTES : Infinity));
  return memo.get(cle) ?? null;
}
/** @type {(G: Reseau, jour: string, fin: number) => HorairesNavettes} */
function parArete(G, jour, fin) {
  const weekend = [0, 6].includes(new Date(jour + 'T12:00:00Z').getUTCDay()),
    /** @type {HorairesNavettes} */
    horaires = new Map(),
    noeud = (/** @type {string} */ n) => G.lift[remonteeParNom(n)]?.[0] ?? -1;
  for (const { semaine, weekend: we, continu, ...l } of NAVETTES) {
    const u = noeud(l.de),
      v = noeud(l.a),
      tous = (weekend && we) || semaine;
    if (u < 0 || v < 0) continue;
    const h = {
      ...l,
      departs: tous.filter(x => x <= fin),
      dernier: tous[tous.length - 1],
      continu: continu && [continu[0], Math.min(continu[1], fin)]
    };
    for (let j = G.off[u]; j < G.off[u + 1]; j++) if (G.ty[j] === 4 && G.to[j] === v) horaires.set(j, h);
  }
  return horaires;
}
