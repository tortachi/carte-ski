/* ================= Journal des erreurs =================
 * Sans cela, une erreur dans un bouton passe inaperçue : « rien ne se passe » et on ne saura jamais pourquoi.
 * Chaque erreur est signalée à l'écran et gardée (20 dernières) dans le stockage local ; on la relit dans
 * Séjour › Journal des erreurs. Installé ici, dans un des premiers fichiers chargés, pour tout couvrir. */
import { arr, cut, toast } from './outils.js';
import { load, save } from './stockage.js';
export const ERR_KEY = 'tvi3.err';
export let errToastT = 0,
  errBusy = false,
  errShown = () => {}; // remplacé par l'affichage du journal (js/donnees/journal.js), via onErrLog
export const onErrLog = f => (errShown = f);
export function logErr(msg, where) {
  // verrou : si l'affichage du journal plantait à son tour, on ne relance pas logErr en boucle
  if (errBusy) return;
  errBusy = true;
  try {
    const a = arr(load(ERR_KEY, []));
    a.push({ t: Date.now(), m: cut(msg || 'Erreur inconnue', 300), w: cut(where || '', 160) });
    save(ERR_KEY, a.slice(-20));
    // un seul message à l'écran toutes les 10 s, même si une erreur se répète en boucle
    if (Date.now() - errToastT > 10000) {
      errToastT = Date.now();
      toast('Un problème est survenu (détail dans Séjour › Journal des erreurs)');
    }
    errShown();
  } catch (e) {
  } finally {
    errBusy = false;
  }
}
if (typeof window !== 'undefined' && window.addEventListener) {
  window.addEventListener('error', e => {
    const f = String(e.filename || '')
      .split('/')
      .pop();
    logErr(e.message, f ? f + ':' + e.lineno : '');
  });
  window.addEventListener('unhandledrejection', e => {
    const r = e.reason;
    // AbortError : partage ou requête annulée volontairement, ce n'est pas une panne
    if (r && r.name === 'AbortError') return;
    logErr(
      r && r.message ? r.message : 'Promesse rejetée : ' + String(r),
      r && r.stack ? String(r.stack).split('\n').slice(0, 2).join(' ') : ''
    );
  });
}
