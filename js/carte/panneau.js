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

// Fermeture explicite de la fiche : le geste de glissement reste disponible.
const feuille = $('#sheet');
const boutonFermer = document.createElement('button');
boutonFermer.type = 'button';
boutonFermer.className = 'sheet-close';
boutonFermer.textContent = 'Fermer';
boutonFermer.setAttribute('aria-label', 'Fermer la fiche détaillée');
boutonFermer.tabIndex = -1;
boutonFermer.addEventListener('click', fermerFiche);
feuille.insertBefore(boutonFermer, $('#grab'));
feuille.setAttribute('aria-hidden', 'true');
let focusAvantFiche = null;
new MutationObserver(() => {
  const ouverte = feuille.classList.contains('on');
  feuille.inert = !ouverte;
  feuille.setAttribute('aria-hidden', String(!ouverte));
  boutonFermer.tabIndex = ouverte ? 0 : -1;
  if (ouverte) {
    focusAvantFiche = document.activeElement;
    boutonFermer.focus();
  } else if (focusAvantFiche && focusAvantFiche !== document.body && focusAvantFiche.isConnected) {
    focusAvantFiche.focus();
    focusAvantFiche = null;
  }
}).observe(feuille, { attributes: true, attributeFilter: ['class'] });

document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && feuille.classList.contains('on')) {
    e.preventDefault();
    fermerFiche();
  }
});

// surligne l'élément d'id donné sur la carte (aucun si id est null)
export function surligner(id, visible = true) {
  if (elementSurligne) elementSurligne.classList.remove('sel');
  elementSurligne = id ? calqueCarte.querySelector(`[data-id="${CSS.escape(id)}"]`) : null;
  if (elementSurligne && visible) elementSurligne.classList.add('sel');
}

export const ouvrirFiche = id => signaler('fiche', id);

export function fermerFiche() {
  if (VUE_3D && VUE_3D.sel) VUE_3D.select(null);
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
