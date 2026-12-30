// @ts-check
/* ================= Journal des erreurs =================
 * Sans cela, une erreur dans un bouton passe inaperçue : « rien ne se passe » et on ne saura jamais pourquoi.
 * Chaque erreur est signalée à l'écran et gardée (20 dernières) dans le stockage local ; on la relit dans
 * Séjour › Journal des erreurs. Installé ici, dans un des premiers fichiers chargés, pour tout couvrir. */
import { avertir, couper, tableau } from './outils.js';
import { ecrire, lire } from './stockage.js';
export const CLE_ERREURS = 'tvi3.err';
let dernierAvisErreur = 0;
export let erreurEnCours = false;
let erreurAffichee = () => {}; // remplacé par l'affichage du journal (js/donnees/journal.js), via surErreurNotee
/** @type {(f: () => void) => void} */
export const surErreurNotee = f => (erreurAffichee = f);
// Rangement des erreurs par domaine, pour savoir où chercher. Aucune position GPS n'est jamais notée.
const CATEGORIES = ['démarrage', 'GPS', 'stockage', 'météo', 'remontées', 'itinéraires', 'service worker', 'autre'];
let versionNotee = ''; // numéro de version de l'appli, posé par js/appli/mise-a-jour.js (pour savoir quelle version a planté)
/** @type {(v: unknown) => string} */
export const direVersion = v => (versionNotee = couper(String(v || ''), 20));
// Catégorie déduite du fichier où l'erreur est tombée (chemin du script).
/** @type {(fichier: unknown) => string} */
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
/** Premier fichier de l'appli cité dans la pile d'une erreur, et sa ligne ; '' si la pile ne dit rien. @type {(e: any) => { fichier: string, ligne: string }} */
function origine(e) {
  const [, fichier = '', ligne = ''] = /(https?:\/\/[^\s()]+?\.m?js)[^\s():]*:(\d+)/.exec(String(e?.stack || '')) ?? [];
  return { fichier, ligne };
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
    const lieu = couper(where || '', 160),
      texte = couper(msg || 'Erreur inconnue', 300),
      meme = a.findIndex(e => e && e.m === texte && e.w === lieu && e.v === versionNotee);
    // la même erreur qui se répète garde une seule ligne, avec le nombre de fois : elle ne chasse pas les autres
    const fois = meme < 0 ? 1 : (+a[meme].n || 1) + 1;
    if (meme >= 0) a.splice(meme, 1);
    a.push({
      t: Date.now(),
      m: texte,
      w: lieu,
      c: CATEGORIES.includes(categorie) ? categorie : 'autre',
      v: versionNotee,
      ...(fois > 1 ? { n: fois } : {})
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
/**
 * D'où vient un blocage : fichier et ligne du script, et l'élément visé (balise, id, classes ; jamais son texte)
 * @param {SecurityPolicyViolationEvent} e
 */
function origineBlocage(e) {
  const c = /** @type {any} */ (e.target),
    balise = c && c.tagName ? String(c.tagName).toLowerCase() : 'page',
    id = c && c.id ? '#' + c.id : '',
    classes = c && c.getAttribute ? String(c.getAttribute('class') || '').replace(/\S+/g, '.$&') : '';
  const fichier = String(e.sourceFile || '')
    .split(/[?#]/)[0]
    .split('/')
    .pop();
  return `${fichier || '?'}:${e.lineNumber || 0} ${balise}${id}${classes.replace(/\s+/g, '')}`;
}
/**
 * iOS pose lui-même un style dans les listes déroulantes qu'il dessine, et notre CSP le refuse : sans conséquence, et
 * l'appli n'y peut rien. Un style écrit par l'appli, lui, reste visible dans l'attribut « style » : il est noté.
 * @param {SecurityPolicyViolationEvent} e
 */
function blocageInterne(e) {
  const c = /** @type {any} */ (e.target);
  return e.violatedDirective === 'style-src-attr' && !!c && c.tagName === 'SELECT' && !c.hasAttribute('style');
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
    // la pile d'abord : une erreur relancée (signaler, evenements.js) donne le fichier qui la relance
    const o = origine(e.error),
      fichier = o.fichier || String(e.filename || ''),
      f = fichier.split('/').pop();
    noterErreur(e.message, f ? f + ':' + (o.ligne || e.lineno) : '', false, categorieDuFichier(fichier));
  });
  // une règle de la CSP qui bloque quelque chose : sur le téléphone elle serait invisible, on la note au journal
  document.addEventListener('securitypolicyviolation', e => {
    if (blocageInterne(e)) return;
    noterErreur(
      'Bloqué par la CSP : ' + e.violatedDirective + ' ← ' + (e.blockedURI || 'en ligne'),
      'csp ' + origineBlocage(e),
      true
    );
  });
  window.addEventListener('unhandledrejection', e => {
    const r = e.reason;
    // AbortError : partage ou requête annulée volontairement, ce n'est pas une panne
    if (r && r.name === 'AbortError') return;
    noterErreur(
      r && r.message ? r.message : 'Promesse rejetée : ' + String(r),
      r && r.stack ? String(r.stack).split('\n').slice(0, 2).join(' ') : '',
      false,
      categorieDuFichier(origine(r).fichier)
    );
  });
}
