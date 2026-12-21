/*
 * Panneau du bas de l'écran (la « fiche ») : le fermer, le glisser vers le bas, retenir l'élément surligné.
 *
 * Le contenu d'une fiche est écrit par carte/fiche.js, tout en haut des couches. Les modules du dessous
 * (carte, GPS, vue 3D…) n'importent donc pas fiche.js : pour ouvrir une fiche ils appellent ouvrirFiche(id),
 * qui envoie l'événement 'fiche' (voir base/evenements.js) ; pour la fermer, fermerFiche() ici.
 */
import { signaler } from '../base/evenements.js';
import { $, calqueCarte } from '../base/outils.js';
import { VUE_3D } from '../etat.js';

// élément de la carte surligné (classe .sel) pendant que sa fiche est ouverte
let elementSurligne = null;

// surligne l'élément d'id donné sur la carte (aucun si id est null)
export function surligner(id, visible = true) {
  if (elementSurligne) elementSurligne.classList.remove('sel');
  elementSurligne = id ? calqueCarte.querySelector(`[data-id="${CSS.escape(id)}"]`) : null;
  if (elementSurligne && visible) elementSurligne.classList.add('sel');
}

export const ouvrirFiche = id => signaler('fiche', id);

// affiche le panneau, une fois son contenu écrit ; id : ce qu'il montre ('' : un simple point de la carte)
export function montrerPanneau(id) {
  $('#sheet').dataset.id = id;
  $('#sheet').classList.add('on');
  $('#sheet').setAttribute('aria-hidden', 'false');
}

export function fermerFiche() {
  if (VUE_3D && VUE_3D.sel) VUE_3D.select(null);
  $('#sheet').classList.remove('on');
  $('#sheet').setAttribute('aria-hidden', 'true');
  $('#sheet').style.transform = '';
  surligner(null);
}

// glisser vers le bas pour fermer
{
  let y0 = null;
  const g = $('#grab'),
    sh = $('#sheet');
  g.addEventListener('pointerdown', e => {
    y0 = e.clientY;
    g.setPointerCapture(e.pointerId);
    sh.style.transition = 'none';
  });
  g.addEventListener('pointermove', e => {
    if (y0 === null) return;
    const dy = Math.max(0, e.clientY - y0);
    sh.style.transform = `translateY(${dy}px)`;
  });
  const end = e => {
    if (y0 === null) return;
    const dy = e.clientY - y0;
    y0 = null;
    sh.style.transition = '';
    sh.style.transform = '';
    if (dy > 50 || Math.abs(dy) < 4) fermerFiche();
  };
  g.addEventListener('pointerup', end);
  g.addEventListener('pointercancel', end);
}
// Fiche : bouton de fermeture (posé une fois par initialiserPanneau(), appelée par js/main.js)
export function initialiserPanneau() {
  $('#sheetX').onclick = fermerFiche;
  // Échap ferme la fiche (sauf si une fenêtre est ouverte par-dessus)
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && $('#sheet').classList.contains('on') && !document.querySelector('.dlg.on')) fermerFiche();
  });
}
