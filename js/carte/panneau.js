/*
 * Panneau du bas de l'écran (la « fiche ») : le fermer, le glisser vers le bas, retenir l'élément surligné.
 *
 * Le contenu d'une fiche est écrit par carte/fiche.js, tout en haut des couches. Les modules du dessous
 * (carte, GPS, vue 3D…) n'importent donc pas fiche.js : pour ouvrir une fiche ils appellent ouvrirFiche(id),
 * qui envoie l'événement 'fiche' (voir base/evenements.js) ; pour la fermer, fermerFiche() ici.
 */
import { signaler } from '../base/evenements.js';
import { $, vp } from '../base/outils.js';
import { T3 } from '../etat.js';

// élément de la carte surligné (classe .sel) pendant que sa fiche est ouverte
let surligne = null;

// surligne l'élément d'id donné sur la carte (aucun si id est null)
export function surligner(id, visible = true) {
  if (surligne) surligne.classList.remove('sel');
  surligne = id ? vp.querySelector(`[data-id="${CSS.escape(id)}"]`) : null;
  if (surligne && visible) surligne.classList.add('sel');
}

export const ouvrirFiche = id => signaler('fiche', id);

export function fermerFiche() {
  if (T3 && T3.sel) T3.select(null);
  $('#sheet').classList.remove('on');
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
