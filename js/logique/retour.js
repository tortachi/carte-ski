// @ts-check
/*
 * Texte de la pastille « Retour » de la carte, d'après les heures limites de dernierDepart (js/trajet/calcul.js).
 * Sans affichage ni état global, testé dans Node (tests/logique.test.mjs).
 */
import { dureeTexte, heureTexte } from '../base/outils.js';

// position plus vieille que cela (minutes) : son âge est écrit dans la pastille
const POSITION_VIEILLE = 2;
// au-delà (minutes), elle ne dit plus rien d'utile sur l'endroit où l'on est : pas de pastille
export const POSITION_PERIMEE = 240;
/**
 * Âge à écrire à côté d'un calcul fait depuis une position gardée.
 * @param {{ t: number }} position
 * @param {number} maintenant en millisecondes
 * @returns {{ minutes: number, vieille: boolean, perimee: boolean }}
 */
export function agePosition(position, maintenant) {
  const minutes = Math.max(0, Math.floor((maintenant - position.t) / 60000));
  return { minutes, vieille: minutes >= POSITION_VIEILLE, perimee: minutes > POSITION_PERIMEE };
}

/**
 * Heures limites, en minutes depuis minuit (voir dernierDepart).
 * @typedef {object} HeuresLimites
 * @property {number | null} ski dernier départ à skis
 * @property {boolean} free retour à skis sans remontée
 * @property {number} skiT durée du trajet, en secondes
 * @property {number | null} bus dernier départ avec le train violet
 * @property {number | null} [skiVent] dernier départ si le vent ferme les liaisons ; -1 : déjà impossible dans ce cas
 */

/** L'heure limite « si le vent ferme les liaisons » est-elle passée ? @type {(skiVent: number | null | undefined, now: number) => boolean} */
export const ventDepasse = (skiVent, now) => skiVent !== null && skiVent !== undefined && skiVent < now;

/**
 * Aucun retour à ce niveau : le cas qui demande le message le plus clair.
 * @param {number} niveau niveau qui permettrait de rentrer (2 rouge, 3 noire), 4 si aucun
 * @returns {string}
 */
export const texteSansRetour = niveau =>
  niveau === 2 || niveau === 3
    ? `Pas de retour à votre niveau : il faut passer par une ${niveau === 2 ? 'rouge' : 'noire'}. Voyez avec les pisteurs`
    : 'Pas de retour trouvé depuis ici : voyez avec les pisteurs, une navette ou un taxi';

/**
 * reste : minutes avant l'heure limite affichée, null s'il n'y en a plus ou pas ; limite : celle dont il s'agit (les
 * alertes de la limite « vent » ne remplacent pas celles de l'heure normale, qui vient plus tard).
 * @param {HeuresLimites} D
 * @param {number} now minutes depuis minuit
 * @param {number} [agePosition] âge de la position utilisée, en minutes
 * @returns {{ texte: string, classe: ''|'warn'|'late', reste: number | null, limite: 'vent'|'ski'|'bus'|'' }}
 */
export function pastilleRetour(D, now, agePosition = 0) {
  const age = agePosition >= POSITION_VIEILLE ? ` · GPS faible, position d'il y a ${dureeTexte(agePosition * 60)}` : '';
  /** @type {(texte: string, classe: ''|'warn'|'late', reste?: number | null, limite?: 'vent'|'ski'|'bus'|'') => any} */
  const r = (texte, classe, reste = null, limite = '') => ({ texte: texte + age, classe, reste, limite });
  if (D.free) return r(`Retour : ${dureeTexte(D.skiT)} à skis, sans remontée`, '');
  // vent fort prévu : l'heure la plus prudente d'abord
  if (D.skiVent !== null && D.skiVent !== undefined && D.skiVent >= now) {
    const reste = D.skiVent - now;
    return r(
      `💨 Retour : partir avant ${heureTexte(D.skiVent)} si le vent ferme les liaisons`,
      reste <= 15 ? 'late' : 'warn',
      reste,
      'vent'
    );
  }
  if (D.ski !== null && D.ski >= now) {
    const reste = D.ski - now;
    // heure « vent » passée : le risque est là, la pastille reste rouge jusqu'au bout
    if (ventDepasse(D.skiVent, now))
      return r(
        `💨 Retour : partez dès que possible, avant que le vent ferme les liaisons · dernière heure ${heureTexte(D.ski)}`,
        'late',
        reste,
        'ski'
      );
    return r(
      reste <= 1
        ? `Retour : partez maintenant (avant ${heureTexte(D.ski)})`
        : `Retour : partir avant ${heureTexte(D.ski)} · ${dureeTexte(reste * 60)}`,
      reste <= 15 ? 'late' : reste <= 30 ? 'warn' : '',
      reste,
      'ski'
    );
  }
  if (D.bus !== null && D.bus >= now)
    return r(`Liaison ratée : train violet, partir avant ${heureTexte(D.bus)}`, 'late', D.bus - now, 'bus');
  return r('Retour difficile : appelez une navette ou un taxi', 'late');
}
