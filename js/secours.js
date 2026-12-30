// @ts-check
/*
 * Filet de secours du démarrage : si un module de l'appli ne se charge pas (fichier manquant, abîmé ou d'une autre version),
 * rien d'autre ne tourne, ni message ni journal. Chargé à part par index.html, avant main.js, et sans aucun import, pour marcher
 * même dans ce cas. js/demarrage.js l'arrête dès qu'il prend la main (finSecours).
 */
const CLE_ERREURS = 'tvi3.err'; // le journal de js/base/erreurs.js, écrit ici directement
const DELAI_PANNE = 1500, // une erreur étrangère (extension du navigateur) n'empêche pas l'appli de démarrer : on attend un peu
  DELAI_LENT = 15000;
let fini = false;

// Le journal garde la panne ; déjà notée par js/base/erreurs.js si ce module-là a pu tourner
/** @type {(message: string) => void} */
function noter(message) {
  try {
    const lu = JSON.parse(localStorage.getItem(CLE_ERREURS) || '[]'),
      a = Array.isArray(lu) ? lu : [],
      m = message.slice(0, 300),
      meme = a.findIndex(e => e && e.m === m);
    if (meme >= 0 && Date.now() - a[meme].t < 10000) return;
    const fois = meme < 0 ? 1 : (+a[meme].n || 1) + 1;
    if (meme >= 0) a.splice(meme, 1);
    a.push({ t: Date.now(), m, w: 'chargement', c: 'démarrage', v: '', ...(fois > 1 ? { n: fois } : {}) });
    localStorage.setItem(CLE_ERREURS, JSON.stringify(a.slice(-20)));
  } catch (e) {} // stockage refusé : le message à l'écran suffit
}

// Une nouvelle version déjà téléchargée répare peut-être la panne : elle prend la main avant le rechargement
async function reessayer() {
  try {
    const r = await Promise.race([
      navigator.serviceWorker?.getRegistration(),
      new Promise(ok => setTimeout(() => ok(null), 1000))
    ]);
    if (r?.waiting) {
      r.waiting.postMessage('skip');
      await new Promise(ok => {
        navigator.serviceWorker.addEventListener('controllerchange', ok, { once: true });
        setTimeout(ok, 3000);
      });
    }
  } catch (e) {} // service worker refusé : simple rechargement
  location.reload();
}

/** @type {(texte: string) => void} */
function afficher(texte) {
  const zone = document.querySelector('#loading .tc');
  if (fini || !zone) return;
  const p = document.createElement('p'),
    b = document.createElement('button');
  p.textContent = texte;
  b.className = 'btn';
  b.textContent = 'Réessayer';
  b.onclick = () => {
    b.disabled = true;
    reessayer();
  };
  zone.replaceChildren(p, b);
}

/** @type {(e: ErrorEvent) => void} */
function surErreur(e) {
  const cible = /** @type {any} */ (e.target);
  // image ou feuille de style manquante : l'appli démarre sans elle
  if (cible !== window && cible?.tagName !== 'SCRIPT') return;
  const message = e.message || 'Fichier non chargé : ' + String(cible.src || '?').replace(/^.*\/(?=js\/)/, '');
  setTimeout(() => {
    if (fini) return;
    clearTimeout(lent);
    noter(message);
    afficher("L'appli n'a pas pu démarrer. Réessayez avec du réseau.");
  }, DELAI_PANNE);
}
// « capture » : un fichier introuvable ne prévient que sa balise <script>, pas la fenêtre
window.addEventListener('error', surErreur, true);
const lent = setTimeout(() => afficher("C'est plus long que prévu : le réseau est lent."), DELAI_LENT);

/** Tous les modules sont chargés : js/demarrage.js affiche désormais ses propres messages. */
export function finSecours() {
  fini = true;
  clearTimeout(lent);
  window.removeEventListener('error', surErreur, true);
}
