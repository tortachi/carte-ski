// @ts-check
/*
 * Installation sur l'écran d'accueil et pastille « Hors ligne ».
 */
import { $, brut, EN_LIGNE_HTTPS, EST_IOS, html } from '../base/outils.js';
import { lire } from '../base/stockage.js';
import { carteJour } from './cartes.js';
import { pretAAfficher } from './pret.js';
/* ================= Installation ================= */
export function carteInstallation() {
  if (pretAAfficher()) return ''; // déjà dans « Prêt à partir ? »
  if (
    !EN_LIGNE_HTTPS ||
    /** @type {any} */ (navigator).standalone ||
    matchMedia('(display-mode: standalone)').matches ||
    lire('tvi3.instOk', false)
  )
    return '';
  // repliée : la consigne se lit d'un toucher, sans encombrer l'écran à chaque ouverture
  return carteJour(
    'Installer la carte',
    html`<p>
        ${
          EST_IOS
            ? brut("Dans Safari, touchez <b>Partager</b> puis <b>Sur l'écran d'accueil</b>.")
            : brut(
                "Dans le menu du navigateur, choisissez <b>Installer l'application</b> ou <b>Ajouter à l'écran d'accueil</b>."
              )
        }
        Elle marchera sans réseau ; ouvrez-la ensuite toujours depuis l'icône.
      </p>
      <button class="btn ghost" data-tact="instok">C'est fait</button>`,
    'tdInstall',
    true
  );
}

// dans Séjour › Réglages (l'écran Aujourd'hui reste sans cette carte)
export function afficherInstallation() {
  const b = $('#instBox');
  if (b) b.innerHTML = carteInstallation();
}

/* ================= Hors ligne ================= */
export function etiquetteReseau() {
  $('#offB').hidden = navigator.onLine;
}
window.addEventListener('online', etiquetteReseau);
window.addEventListener('offline', etiquetteReseau);
