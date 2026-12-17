/* ================= Bouton ou geste « retour » =================
 * L'appli n'a qu'une page : sans cela, « retour » sur Android quitte la carte au lieu de fermer
 * la fiche ouverte. Une entrée d'historique « garde » est remise après chaque retour intercepté. */
import { $ } from '../base/outils.js';
import { pickMode, setPickMode } from '../carte/deplacement.js';
import { fermerFiche } from '../carte/panneau.js';
import { go } from '../ecrans/navigation.js';
import { T3, WIDE } from '../etat.js';
function backClose() {
  const d = document.querySelector('.dlg.on');
  if (d) return (d.classList.remove('on'), true);
  if ($('#lay').classList.contains('on')) return ($('#lay').classList.remove('on'), true);
  if ($('#sheet').classList.contains('on')) return (fermerFiche(), true);
  if (typeof T3 !== 'undefined' && T3 && T3.pano_on) return (T3.panoOff(), true);
  if ($('#v3d').classList.contains('on')) return ($('#x3d').click(), true);
  if (pickMode) {
    setPickMode(null);
    $('#pickhint').classList.remove('on');
    return true;
  }
  if (!WIDE.matches && document.querySelector('.view.on:not(#vMap)')) return (go('vMap'), true);
  return false;
}
export function backGuard() {
  try {
    history.pushState({ carte: 1 }, '');
  } catch (e) {
    return;
  }
  window.addEventListener('popstate', () => {
    if (backClose()) history.pushState({ carte: 1 }, '');
    else history.back(); // rien à fermer : on laisse vraiment quitter
  });
}
