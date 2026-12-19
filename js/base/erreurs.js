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
/**
 * @param {string} msg
 * @param {string} [where] fichier et ligne
 * @param {boolean} [discret] noter sans message à l'écran (anomalie sans conséquence pour l'utilisateur)
 */
export function noterErreur(msg, where, discret = false) {
  // verrou : si l'affichage du journal plantait à son tour, on ne relance pas noterErreur en boucle
  if (erreurEnCours) return;
  erreurEnCours = true;
  try {
    const a = tableau(lire(CLE_ERREURS, []));
    a.push({ t: Date.now(), m: couper(msg || 'Erreur inconnue', 300), w: couper(where || '', 160) });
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
    const f = String(e.filename || '')
      .split('/')
      .pop();
    noterErreur(e.message, f ? f + ':' + e.lineno : '');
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
