// @ts-check
/*
 * Téléchargement de l'état des remontées publié sur GitHub (URL_ETAT_REMONTEES) : au démarrage, au retour
 * dans l'appli et sur demande (bouton Actualiser), jamais par minuterie (batterie). Rien n'est envoyé :
 * une simple lecture, sans cookie ni adresse de la page d'origine. Un fichier invalide est refusé en entier
 * et l'état précédent reste (noté dans le journal des erreurs).
 */
import { URL_ETAT_REMONTEES } from '../base/constantes.js';
import { noterErreur } from '../base/erreurs.js';
import { EN_LIGNE_HTTPS } from '../base/outils.js';
import { DECALAGE_ESSAI } from '../base/temps.js';
import { REGLAGES, REMONTEES } from '../etat.js';
import { validerEtat } from '../logique/ouvertures.js';
import { enregistrerEtatPublie, idsRemontees } from './etat-ouvertures.js';

// délai maximal d'une lecture (réseau de montagne), taille maximale acceptée
const DELAI = 8000,
  TAILLE_MAX = 200e3;
// intervalle minimal entre deux lectures automatiques, en minutes (le fichier change toutes les 20 min)
const INTERVALLE = 10,
  INTERVALLE_ECO = 30;
/** @typedef {'ok'|'ancien'|'invalide'|'reseau'|'ignore'} ResultatLecture */
let derniereTentative = 0;
/** @type {Promise<ResultatLecture> | null} */
let enCours = null;

/**
 * @param {boolean} [force] bouton Actualiser : sans attendre l'intervalle minimal
 * @returns {Promise<ResultatLecture>}
 */
export function telechargerOuvertures(force = false) {
  if (enCours) return enCours;
  if (!EN_LIGNE_HTTPS || !REGLAGES.ouvLive || DECALAGE_ESSAI || !REMONTEES.length) return Promise.resolve('ignore');
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return Promise.resolve('reseau');
  const pause = (REGLAGES.eco ? INTERVALLE_ECO : INTERVALLE) * 60e3;
  if (!force && Date.now() - derniereTentative < pause) return Promise.resolve('ignore');
  derniereTentative = Date.now();
  enCours = lire().finally(() => (enCours = null));
  return enCours;
}

/** @returns {Promise<ResultatLecture>} */
async function lire() {
  let texte;
  try {
    const r = await fetch(URL_ETAT_REMONTEES, {
      cache: 'no-store',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      // jamais suivre une redirection : seul le fichier publié par ce dépôt est lu (la CSP le garantit aussi)
      redirect: 'error',
      signal: AbortSignal.timeout(DELAI)
    });
    if (!r.ok) return 'reseau';
    texte = await r.text();
  } catch (e) {
    return 'reseau'; // pas de réseau, délai dépassé : rien d'anormal en montagne
  }
  if (texte.length > TAILLE_MAX) {
    noterErreur('État des remontées refusé : fichier trop gros', 'ouvertures', true, 'remontées');
    return 'invalide';
  }
  let json;
  try {
    json = JSON.parse(texte);
  } catch (e) {
    noterErreur('État des remontées refusé : fichier illisible', 'ouvertures', true, 'remontées');
    return 'invalide';
  }
  const v = validerEtat(json, idsRemontees(), Date.now());
  if (v.ok === false) {
    noterErreur('État des remontées refusé : ' + v.raison, 'ouvertures', true, 'remontées');
    return 'invalide';
  }
  return enregistrerEtatPublie(v.etat) ? 'ok' : 'ancien';
}

// au retour dans l'appli (téléphone déverrouillé, autre appli quittée)
if (typeof document !== 'undefined')
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') telechargerOuvertures();
  });
