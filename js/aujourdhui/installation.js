/*
 * Installation sur l'écran d'accueil et pastille « Hors ligne ».
 */
import { $, HOSTED, html, IOS, raw } from '../base/outils.js';
import { load } from '../base/stockage.js';
import { tdCard } from './cartes.js';
import { readyOn } from './pret.js';
/* ================= Installation ================= */
export function tdInstall() {
  if (readyOn()) return ''; // déjà dans « Prêt à partir ? »
  if (!HOSTED || navigator.standalone || matchMedia('(display-mode: standalone)').matches || load('tvi3.instOk', false))
    return '';
  return tdCard(
    'Installer la carte',
    html`<p>
        ${
          IOS
            ? raw("Dans Safari, touchez <b>Partager</b> puis <b>Sur l'écran d'accueil</b>.")
            : raw(
                "Dans le menu du navigateur, choisissez <b>Installer l'application</b> ou <b>Ajouter à l'écran d'accueil</b>."
              )
        }
        Elle marchera sans réseau ; ouvrez-la ensuite toujours depuis l'icône.
      </p>
      <button class="btn ghost" data-tact="instok">C'est fait</button>`
  );
}

/* ================= Hors ligne ================= */
export function netBadge() {
  $('#offB').hidden = navigator.onLine;
}
window.addEventListener('online', netBadge);
window.addEventListener('offline', netBadge);
