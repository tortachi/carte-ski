/* ================= Mise à jour de l'appli (service worker, sw.js) =================
 * Une nouvelle version se télécharge en entier en arrière-plan puis attend (« waiting ») : si le réseau coupe,
 * la carte hors ligne reste intacte. Elle ne prend la main qu'à un moment sûr, choisi ici :
 *  - au démarrage (version téléchargée lors d'une visite précédente) ;
 *  - quand l'appli passe en arrière-plan ou en revient (le rechargement passe inaperçu) ;
 *  - avec le bouton « Version … » en bas de Séjour.
 * Jamais pendant un guidage GPS. La page se recharge aussitôt : elle ne mélange jamais son code avec les fichiers
 * d'une autre version (avant, la nouvelle version prenait la main pendant que l'ancien code tournait encore,
 * et la vue 3D chargeait alors les fichiers de la nouvelle). */
import { $, barW, HOSTED, html, toast } from '../base/outils.js';
import { GUIDE } from '../etat.js';
import { trkFlush } from '../gps/suivi.js';
const SW = HOSTED && 'serviceWorker' in navigator ? navigator.serviceWorker : null;
// version qui gère la page : quand elle est remplacée par une autre, la page se recharge. Au tout premier
// lancement, il n'y en a pas encore : cette première prise en main ne recharge pas (rien à remplacer).
let swCtl = SW && SW.controller,
  swReg = null,
  swReloading = false;
function swApply(force) {
  const w = swReg && swReg.waiting;
  if (!w || !SW.controller || (!force && GUIDE)) return false;
  trkFlush(); // trace GPS en cours : écrite avant le rechargement (l'enregistrement reprend ensuite tout seul)
  w.postMessage('skip');
  return true;
}
if (SW) {
  SW.addEventListener('controllerchange', () => {
    if (!swCtl) {
      swCtl = SW.controller;
      return;
    }
    if (swReloading) return;
    swReloading = true;
    if (verBusy) toast('Nouvelle version installée');
    setTimeout(() => location.reload(), verBusy ? 400 : 0);
  });
  SW.getRegistration()
    .then(r => {
      if (r && !swReg) swReg = r;
      swApply();
    })
    .catch(() => {});
  document.addEventListener('visibilitychange', () => swApply());
}
/* Progression du téléchargement de la carte hors ligne (premier lancement, environ 14 Mo).
 * Le service worker envoie { type: 'sw-progres', fait, total } pendant son installation (tools/sw-body.js).
 * Au premier lancement seulement (aucune version installée), un bandeau prévient (Wi-Fi conseillé) et montre
 * le pourcentage, puis confirme que la carte marche hors ligne. Une mise à jour, elle, reste discrète. */
const premierLancement = SW && !SW.controller;
function dlBar(fait, total) {
  let el = $('#dlBar');
  if (!el) {
    el = document.createElement('div');
    el.id = 'dlBar';
    el.className = 'dlbar';
    el.setAttribute('role', 'status');
    el.innerHTML = html`<span id="dlTxt"></span><i class="dlp"><b id="dlP" data-w="0"></b></i>`;
    document.body.appendChild(el);
  }
  const pc = Math.floor((100 * fait) / total);
  if (fait >= total) {
    $('#dlTxt').textContent = 'Carte prête : elle marche maintenant sans réseau.';
    setTimeout(() => el.remove(), 4000);
  } else $('#dlTxt').textContent = `Téléchargement de la carte hors ligne : ${pc} % (Wi-Fi conseillé, environ 14 Mo)`;
  $('#dlP').dataset.w = pc;
  barW(el);
}
if (SW && premierLancement)
  SW.addEventListener('message', e => {
    const d = e.data;
    if (d && d.type === 'sw-progres' && d.total > 0) dlBar(d.fait, d.total);
  });

// appelé une fois l'appli affichée : le premier téléchargement (14 Mo) ne ralentit pas le démarrage
export function swRegister() {
  if (!SW) return;
  if (premierLancement) dlBar(0, 1);
  SW.register('sw.js')
    .then(r => {
      swReg = r;
      r.addEventListener('updatefound', () => {
        const w = r.installing;
        w &&
          w.addEventListener('statechange', () => {
            if (w.state === 'installed' && SW.controller && !verBusy)
              toast("Nouvelle version prête : elle s'installera quand vous quitterez l'appli");
          });
      });
    })
    .catch(() => {});
}
// attend la fin du téléchargement d'une nouvelle version : le service worker en attente, ou null si elle a échoué
export const swInstalled = reg => {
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
const verOf = t => {
  const m = /ski-([0-9a-f]{10})/.exec(t || '');
  return m ? m[1] : null;
};
// version en service : demandée au service worker (pendant une mise à jour, deux caches ski-… coexistent) ;
// à défaut (version plus ancienne qui ne répond pas), lue dans le nom du cache
export async function verCur() {
  try {
    const c = SW && SW.controller;
    if (c) {
      const v = await new Promise(res => {
        const ch = new MessageChannel();
        ch.port1.onmessage = e => res(verOf(e.data));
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
async function verShow() {
  const v = await verCur();
  $('#verN').textContent = v ? v.slice(0, 7) : HOSTED ? 'non installée' : 'locale';
}
let verBusy = false;
export async function verUpdate() {
  if (verBusy) return;
  const b = $('#verB'),
    lab = t => {
      b.firstChild.textContent = t + ' ';
    };
  if (!SW) {
    location.reload();
    return;
  }
  verBusy = true;
  b.classList.add('busy');
  lab('Recherche…');
  const done = msg => {
    verBusy = false;
    b.classList.remove('busy');
    lab('Version');
    if (msg) toast(msg);
  };
  try {
    const reg = swReg || (await SW.getRegistration());
    if (!reg || !SW.controller) {
      done();
      location.reload();
      return;
    }
    swReg = reg;
    // version déjà téléchargée qui attend : on la prend, même sans réseau
    if (swApply(true)) return;
    if (!navigator.onLine) {
      done('Pas de réseau : la mise à jour se fait en wifi ou en 4G');
      return;
    }
    const r = await fetch('sw.js?v=' + Date.now(), { cache: 'no-store' });
    if (!r.ok) throw 0;
    const neu = verOf(await r.text()),
      cur = await verCur();
    if (neu && cur && neu === cur) {
      done('Vous avez déjà la dernière version');
      return;
    }
    lab('Téléchargement…');
    const w = await Promise.race([
      swInstalled(reg),
      reg.update().then(() => new Promise(res => setTimeout(() => res(null), 180000)))
    ]);
    if (!w || !swApply(true))
      done("Mise à jour pas terminée : réessayez avec un meilleur réseau. L'ancienne version reste utilisable.");
  } catch (e) {
    done('Impossible de joindre le site : réessayez plus tard');
  }
}
$('#verB').onclick = verUpdate;
verShow();
