// @ts-check
/* ================= Bouton ou geste « retour » =================
 * L'appli n'a qu'une page : sans cela, « retour » sur Android quitte la carte au lieu de fermer
 * la fiche ouverte. Une entrée d'historique « garde » est remise après chaque retour intercepté. */
import { $ } from '../base/outils.js';
import { changerModeChoix, modeChoix } from '../carte/toucher-carte.js';
import { fermerFiche } from '../carte/panneau.js';
import { afficherEcran } from '../ecrans/navigation.js';
import { GRAND_ECRAN, VUE_3D } from '../etat.js';
function fermerAuRetour() {
  const d = document.querySelector('.dlg.on');
  if (d) return (d.classList.remove('on'), true);
  if ($('#lay').classList.contains('on')) return ($('#lay').classList.remove('on'), true);
  if ($('#sheet').classList.contains('on')) return (fermerFiche(), true);
  if (typeof VUE_3D !== 'undefined' && VUE_3D && VUE_3D.pano_on) return (VUE_3D.panoOff(), true);
  if ($('#v3d').classList.contains('on')) return ($('#x3d').click(), true);
  if ($('#vsch').classList.contains('on')) return ($('#xsch').click(), true);
  if (modeChoix) {
    changerModeChoix(null);
    $('#pickhint').classList.remove('on');
    return true;
  }
  if (!GRAND_ECRAN.matches && document.querySelector('.view.on:not(#vMap)')) return (afficherEcran('vMap'), true);
  return false;
}
// une seule fois : l'appli appelle gererRetour à chaque démarrage d'écran, un écouteur de plus à chaque fois sinon
let retourPrepare = false;
export function gererRetour() {
  if (retourPrepare) return;
  try {
    history.pushState({ carte: 1 }, '');
  } catch (e) {
    return;
  }
  retourPrepare = true;
  window.addEventListener('popstate', () => {
    if (fermerAuRetour()) history.pushState({ carte: 1 }, '');
    else history.back(); // rien à fermer : on laisse vraiment quitter
  });
}
