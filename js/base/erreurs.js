// @ts-check
/* ================= Journal des erreurs =================
 * Sans cela, une erreur dans un bouton passe inaperçue : « rien ne se passe » et on ne saura jamais pourquoi.
 * Chaque erreur est signalée à l'écran et gardée (20 dernières) dans le stockage local ; on la relit dans
 * Séjour › Journal des erreurs. Installé ici, dans un des premiers fichiers chargés, pour tout couvrir. */
import { avertir, couper, tableau } from './outils.js';
import { ecrire, lire } from './stockage.js';
export const CLE_ERREURS = 'tvi3.err';
export let dernierAvisErreur = 0,
  erreurEnCours = false,
  erreurAffichee = () => {}; // remplacé par l'affichage du journal (js/donnees/journal.js), via surErreurNotee
export const surErreurNotee = f => (erreurAffichee = f);
// Rangement des erreurs par domaine, pour savoir où chercher. Aucune position GPS n'est jamais notée.
export const CATEGORIES = [
  'démarrage',
  'GPS',
  'stockage',
  'météo',
  'remontées',
  'itinéraires',
  'service worker',
  'autre'
];
let versionNotee = ''; // numéro de version de l'appli, posé par js/appli/mise-a-jour.js (pour savoir quelle version a planté)
export const direVersion = v => (versionNotee = couper(String(v || ''), 20));
// Catégorie déduite du fichier où l'erreur est tombée (chemin du script).
export function categorieDuFichier(fichier) {
  const f = String(fichier || '');
  if (/sw\.js|sw-body/.test(f)) return 'service worker';
  if (/\/gps\//.test(f)) return 'GPS';
  if (/\/meteo\//.test(f)) return 'météo';
  if (/\/ouvertures\//.test(f)) return 'remontées';
  if (/\/donnees\//.test(f)) return 'stockage';
  if (/\/(trajet|logique)\//.test(f)) return 'itinéraires';
  if (/\/(demarrage|main|appli)\.js/.test(f)) return 'démarrage';
  return 'autre';
}
/**
 * @param {string} msg
 * @param {string} [where] fichier et ligne
 * @param {boolean} [discret] noter sans message à l'écran (anomalie sans conséquence pour l'utilisateur)
 * @param {string} [categorie] une des CATEGORIES (« autre » par défaut)
 */
export function noterErreur(msg, where, discret = false, categorie = 'autre') {
  // verrou : si l'affichage du journal plantait à son tour, on ne relance pas noterErreur en boucle
  if (erreurEnCours) return;
  erreurEnCours = true;
  try {
    const a = tableau(lire(CLE_ERREURS, []));
    a.push({
      t: Date.now(),
      m: couper(msg || 'Erreur inconnue', 300),
      w: couper(where || '', 160),
      c: CATEGORIES.includes(categorie) ? categorie : 'autre',
      v: versionNotee
    });
    ecrire(CLE_ERREURS, a.slice(-20));
    // un seul message à l'écran toutes les 10 s, même si une erreur se répète en boucle
    if (!discret && Date.now() - dernierAvisErreur > 10000) {
      dernierAvisErreur = Date.now();
      avertir('Un problème est survenu (détail dans Séjour › Journal des erreurs)');
    }
    erreurAffichee();
  } catch (e) {
  } finally {
    erreurEnCours = false;
  }
}
if (typeof window !== 'undefined' && window.addEventListener) {
  window.addEventListener('error', e => {
    // Avis sans conséquence, surtout sous Safari : la mise en page a encore bougé (police qui arrive, en-tête qui
    // grandit) pendant que le navigateur prévenait un ResizeObserver. La nouvelle taille est livrée à l'image suivante,
    // rien n'est perdu, et reporter notre dessin n'y change rien (issue #77) : ni message, ni journal.
    if (/^ResizeObserver loop /.test(e.message)) {
      e.preventDefault();
      return;
    }
    const f = String(e.filename || '')
      .split('/')
      .pop();
    noterErreur(e.message, f ? f + ':' + e.lineno : '', false, categorieDuFichier(e.filename));
  });
  // une règle de la CSP qui bloque quelque chose : sur le téléphone elle serait invisible, on la note au journal
  document.addEventListener('securitypolicyviolation', e =>
    noterErreur('Bloqué par la CSP : ' + e.violatedDirective + ' ← ' + (e.blockedURI || 'en ligne'), 'csp', true)
  );
  window.addEventListener('unhandledrejection', e => {
    const r = e.reason;
    // AbortError : partage ou requête annulée volontairement, ce n'est pas une panne
    if (r && r.name === 'AbortError') return;
    noterErreur(
      r && r.message ? r.message : 'Promesse rejetée : ' + String(r),
      r && r.stack ? String(r.stack).split('\n').slice(0, 2).join(' ') : ''
    );
  });
}
