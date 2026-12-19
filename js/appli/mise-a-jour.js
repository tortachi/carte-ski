/* ================= Mise à jour de l'appli (service worker, sw.js) =================
 * Une nouvelle version se télécharge en entier en arrière-plan puis attend (« waiting ») : si le réseau coupe,
 * la carte hors ligne reste intacte. Elle ne prend la main qu'à un moment sûr, choisi ici :
 *  - au démarrage (version téléchargée lors d'une visite précédente) ;
 *  - quand l'appli passe en arrière-plan ou en revient (le rechargement passe inaperçu) ;
 *  - avec le bouton « Version … » en bas de Séjour.
 * Jamais pendant un guidage GPS ni sur l'écran SOS. La page se recharge aussitôt : elle ne mélange jamais son code avec les fichiers
 * d'une autre version (avant, la nouvelle version prenait la main pendant que l'ancien code tournait encore,
 * et la vue 3D chargeait alors les fichiers de la nouvelle). */
import { $, avertir, EN_LIGNE_HTTPS, html, largeurBarres } from '../base/outils.js';
import { GUIDAGE } from '../etat.js';
import { ecrireFileTrace, ENREGISTREMENT } from '../gps/suivi.js';
const SERVICE_WORKER = EN_LIGNE_HTTPS && 'serviceWorker' in navigator ? navigator.serviceWorker : null;
// version qui gère la page : quand elle est remplacée par une autre, la page se recharge. Au tout premier
// lancement, il n'y en a pas encore : cette première prise en main ne recharge pas (rien à remplacer).
let swControleur = SERVICE_WORKER && SERVICE_WORKER.controller,
  swEnregistrement = null,
  rechargementEnCours = false;
// un rechargement ferait perdre le guidage, ou quitter l'écran SOS pendant l'appel aux secours
const momentSensible = () => GUIDAGE || ENREGISTREMENT || $('#vSos').classList.contains('on');
function appliquerMiseAJour(force) {
  const w = swEnregistrement && swEnregistrement.waiting;
  if (!w || !SERVICE_WORKER.controller || (!force && momentSensible())) return false;
  ecrireFileTrace(); // trace GPS en cours : derniers points écrits avant le rechargement, de façon synchrone (l'enregistrement reprend ensuite tout seul)
  w.postMessage('skip');
  return true;
}
if (SERVICE_WORKER) {
  SERVICE_WORKER.addEventListener('controllerchange', () => {
    if (!swControleur) {
      swControleur = SERVICE_WORKER.controller;
      return;
    }
    if (rechargementEnCours) return;
    rechargementEnCours = true;
    if (versionOccupee) avertir('Nouvelle version installée');
    setTimeout(() => location.reload(), versionOccupee ? 400 : 0);
  });
  SERVICE_WORKER.getRegistration()
    .then(r => {
      if (r && !swEnregistrement) swEnregistrement = r;
      appliquerMiseAJour();
    })
    .catch(() => {});
  document.addEventListener('visibilitychange', () => appliquerMiseAJour());
}
/* Progression du téléchargement de la carte hors ligne (premier lancement, environ 14 Mo).
 * Le service worker envoie { type: 'sw-progres', fait, total } pendant son installation (tools/sw-body.js).
 * Au premier lancement seulement (aucune version installée), un bandeau prévient (Wi-Fi conseillé) et montre
 * le pourcentage, puis confirme que la carte marche hors ligne. Une mise à jour, elle, reste discrète. */
const premierLancement = SERVICE_WORKER && !SERVICE_WORKER.controller;
let bandeauFerme = false; // fermé à la main : le téléchargement continue sans bandeau
function bandeauTelechargement(fait, total) {
  if (bandeauFerme) return;
  let el = $('#dlBar');
  if (!el) {
    el = document.createElement('div');
    el.id = 'dlBar';
    el.className = 'dlbar';
    el.setAttribute('role', 'status');
    el.innerHTML = html`<span id="dlTxt"></span
      ><button type="button" id="dlX" aria-label="Masquer, le téléchargement continue">✕</button
      ><i class="dlp"><b id="dlP" data-w="0"></b></i>`;
    document.body.appendChild(el);
    $('#dlX').onclick = () => {
      bandeauFerme = true;
      el.remove();
    };
  }
  const pc = Math.floor((100 * fait) / total);
  if (fait >= total) {
    $('#dlTxt').textContent = 'Carte prête : elle marche maintenant sans réseau.';
    setTimeout(() => el.remove(), 4000);
  } else $('#dlTxt').textContent = `Carte hors ligne : ${pc} % · 14 Mo, Wi-Fi conseillé`;
  $('#dlP').dataset.w = pc;
  largeurBarres(el);
}
if (SERVICE_WORKER && premierLancement)
  SERVICE_WORKER.addEventListener('message', e => {
    const d = e.data;
    if (d && d.type === 'sw-progres' && d.total > 0) bandeauTelechargement(d.fait, d.total);
  });

// appelé une fois l'appli affichée : le premier téléchargement (14 Mo) ne ralentit pas le démarrage
export function enregistrerServiceWorker() {
  if (!SERVICE_WORKER) return;
  // fonds de carte manqués pendant une mise à jour sur réseau faible : repris maintenant, s'il y en a
  if (SERVICE_WORKER.controller && navigator.onLine) SERVICE_WORKER.controller.postMessage('completer');
  if (premierLancement) bandeauTelechargement(0, 1);
  SERVICE_WORKER.register('sw.js')
    .then(r => {
      swEnregistrement = r;
      r.addEventListener('updatefound', () => {
        const w = r.installing;
        w &&
          w.addEventListener('statechange', () => {
            if (w.state === 'installed' && SERVICE_WORKER.controller && !versionOccupee)
              avertir("Nouvelle version prête : elle s'installera quand vous quitterez l'appli");
          });
      });
    })
    .catch(() => {
      // installation refusée (navigation privée, mémoire pleine) : pas de bandeau bloqué à 0 %
      if (!$('#dlBar')) return;
      $('#dlBar').remove();
      avertir("La carte hors ligne n'a pas pu s'installer : l'appli marche, mais avec du réseau");
    });
}
// attend la fin du téléchargement d'une nouvelle version : le service worker en attente, ou null si elle a échoué
export const versionInstallee = reg => {
  if (reg.waiting) return Promise.resolve(reg.waiting);
  let res;
  const done = new Promise(r => (res = r));
  const watch = w =>
    w &&
    w.addEventListener('statechange', () => {
      if (w.state === 'installed') res(reg.waiting || w);
      else if (w.state === 'redundant') res(null);
    });
  watch(reg.installing);
  // écouteur retiré dès la réponse : avant, chaque appui sur « Version » en ajoutait un de plus
  const onFound = () => watch(reg.installing);
  reg.addEventListener('updatefound', onFound);
  done.then(() => reg.removeEventListener('updatefound', onFound));
  return done;
};

/* Bouton discret « Version … » en bas de Séjour */
const versionDe = t => {
  const m = /ski-([0-9a-f]{10})/.exec(t || '');
  return m ? m[1] : null;
};
// version en service : demandée au service worker (pendant une mise à jour, deux caches ski-… coexistent) ;
// à défaut (version plus ancienne qui ne répond pas), lue dans le nom du cache
export async function versionActuelle() {
  try {
    const c = SERVICE_WORKER && SERVICE_WORKER.controller;
    if (c) {
      const v = await new Promise(res => {
        const ch = new MessageChannel();
        ch.port1.onmessage = e => res(versionDe(e.data));
        c.postMessage('ver', [ch.port2]);
        setTimeout(() => res(null), 1000);
      });
      if (v) return v;
    }
    const k = (await caches.keys()).find(k => /^ski-[0-9a-f]{10}$/.test(k));
    return k ? k.slice(4) : null;
  } catch (e) {
    return null;
  }
}
async function afficherVersion() {
  const v = await versionActuelle();
  $('#verN').textContent = v ? v.slice(0, 7) : EN_LIGNE_HTTPS ? 'non installée' : 'locale';
}
let versionOccupee = false;
export async function chercherMiseAJour() {
  if (versionOccupee) return;
  const b = $('#verB'),
    lab = t => {
      b.firstChild.textContent = t + ' ';
    };
  if (!SERVICE_WORKER) {
    location.reload();
    return;
  }
  versionOccupee = true;
  b.classList.add('busy');
  lab('Recherche…');
  const done = msg => {
    versionOccupee = false;
    b.classList.remove('busy');
    lab('Version');
    if (msg) avertir(msg);
  };
  try {
    const reg = swEnregistrement || (await SERVICE_WORKER.getRegistration());
    if (!reg || !SERVICE_WORKER.controller) {
      done();
      location.reload();
      return;
    }
    swEnregistrement = reg;
    // version déjà téléchargée qui attend : on la prend, même sans réseau
    if (appliquerMiseAJour(true)) return;
    if (!navigator.onLine) {
      done('Pas de réseau : la mise à jour se fait en wifi ou en 4G');
      return;
    }
    const r = await fetch('sw.js?v=' + Date.now(), { cache: 'no-store' });
    if (!r.ok) throw 0;
    const neu = versionDe(await r.text()),
      cur = await versionActuelle();
    if (neu && cur && neu === cur) {
      done('Vous avez déjà la dernière version');
      return;
    }
    lab('Téléchargement…');
    const w = await Promise.race([
      versionInstallee(reg),
      reg.update().then(() => new Promise(res => setTimeout(() => res(null), 180000)))
    ]);
    if (!w || !appliquerMiseAJour(true))
      done("Mise à jour pas terminée : réessayez avec un meilleur réseau. L'ancienne version reste utilisable.");
  } catch (e) {
    done('Impossible de joindre le site : réessayez plus tard');
  }
}
$('#verB').onclick = chercherMiseAJour;
afficherVersion();
