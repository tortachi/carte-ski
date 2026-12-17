/*
 * État du jour des pistes et des remontées (ouvertes, fermées, damées, heures du jour), quand le téléphone a du
 * réseau. Le bulletin officiel d'ouverture ne se laisse pas lire depuis une page web : une tâche GitHub
 * (.github/workflows/etat-direct.yml) le recopie toutes les 15 minutes dans etat.json, sur la branche
 * « etat-direct » du dépôt. On le télécharge au démarrage, au retour du réseau et toutes les 10 minutes quand
 * l'appli est à l'écran ; le dernier reçu est gardé (tvi3.etat) et ne compte que le jour de son bulletin.
 * Application aux données : js/logique/etat-direct.js ; la carte grise ce qui est fermé, les trajets l'évitent.
 */
import { signaler } from '../base/evenements.js';
import { EN_LIGNE_HTTPS } from '../base/outils.js';
import { ecrire, lire } from '../base/stockage.js';
import { aujourdhui } from '../base/temps.js';
import { marquerFermes } from '../carte/dessin.js';
import { PISTES, REMONTEES } from '../etat.js';
import { appliquerEtatDirect } from '../logique/etat-direct.js';
import { oublierCalculs } from './calcul.js';

export const ADRESSE_ETAT = 'https://raw.githubusercontent.com/tortachi/carte-ski/etat-direct/etat.json';
const CLE = 'tvi3.etat',
  INTERVALLE = 10 * 60e3;
// dernier état reçu (contenu de etat.json, avec t : heure de réception) et bilan de son application
export let ETAT_DIRECT = null,
  BILAN_ETAT = { stations: [], remontees: 0, pistes: 0 };
let enCours = false,
  jourApplique = '';

// applique l'état gardé (ou rien) aux pistes et remontées, puis prévient carte, trajets et écrans
export function appliquerEtat() {
  const jour = aujourdhui();
  BILAN_ETAT = appliquerEtatDirect(ETAT_DIRECT, PISTES, REMONTEES, jour);
  jourApplique = jour;
  oublierCalculs();
  marquerFermes();
  signaler('heure-limite');
  signaler('aujourdhui');
}

export async function telechargerEtat() {
  if (!EN_LIGNE_HTTPS || enCours || !navigator.onLine) return;
  enCours = true;
  // en montagne, le réseau peut « pendre » sans jamais répondre : on abandonne au bout de 12 s
  try {
    const r = await fetch(ADRESSE_ETAT, { cache: 'no-store', signal: AbortSignal.timeout(12000) });
    if (!r.ok) throw 0;
    const E = await r.json();
    if (!E || E.v !== 1 || typeof E.maj !== 'object') throw 0;
    const avant = JSON.stringify(ETAT_DIRECT && { ...ETAT_DIRECT, t: 0 });
    ETAT_DIRECT = { ...E, t: Date.now() };
    ecrire(CLE, ETAT_DIRECT);
    if (JSON.stringify({ ...ETAT_DIRECT, t: 0 }) !== avant) appliquerEtat();
  } catch {
    // pas de réseau, tâche arrêtée, fichier absent : on garde le dernier état reçu
  } finally {
    enCours = false;
  }
}

// au démarrage (après le dessin de la carte) : état gardé, puis téléchargement si le réseau le permet
export function preparerEtatDirect() {
  const E = lire(CLE, null);
  ETAT_DIRECT = E && E.v === 1 ? E : null;
  if (ETAT_DIRECT) appliquerEtat();
  telechargerEtat();
  window.addEventListener('online', telechargerEtat);
  setInterval(() => {
    if (document.visibilityState !== 'visible') return;
    if (jourApplique !== aujourdhui()) appliquerEtat(); // minuit passé : l'état d'hier ne compte plus
    telechargerEtat();
  }, INTERVALLE);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    if (jourApplique !== aujourdhui()) appliquerEtat();
    // 5 s plus tard : une mise à jour de l'appli, installée au retour au premier plan (appli/mise-a-jour.js),
    // passe d'abord. Une requête en cours retarde la prise en main de la nouvelle version.
    if (!ETAT_DIRECT || Date.now() - ETAT_DIRECT.t > INTERVALLE)
      setTimeout(() => document.visibilityState === 'visible' && telechargerEtat(), 5000);
  });
}
