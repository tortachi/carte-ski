// @ts-check
/*
 * Toucher la carte 2D : ouvrir une fiche, choisir le départ ou l'arrivée d'un trajet, ajouter un point perso.
 */
import { ecouter, signaler } from '../base/evenements.js';
import { $, nomSur } from '../base/outils.js';
import { enregistrerChoix, GRAND_ECRAN, mesPoints } from '../etat.js';
import { versCarte, versSvg } from './deplacement.js';
import { fermerFiche, ouvrirFiche } from './panneau.js';

export let modeAjout = false;
/** @type {{ x: number, y: number } | null} */
export let pointEnAttente = null;
/** Lieu à choisir en touchant la carte : départ ou arrivée. @type {'from' | 'to' | null} */
export let modeChoix = null;
/** @type {(e: PointerEvent) => { x: number, y: number }} */
function pointCarte(e) {
  const s = versSvg(e.clientX, e.clientY),
    p = versCarte(s.x, s.y);
  return { x: +p.x.toFixed(1), y: +p.y.toFixed(1) };
}
ecouter('carte-touchee', (e, cible) => {
  if (modeChoix) {
    const w = pointCarte(e);
    signaler('lieu-choisi', modeChoix, w.x, w.y);
    return;
  }
  if (modeAjout) {
    pointEnAttente = pointCarte(e);
    $('#pName').value = '';
    $('#dlgAdd').classList.add('on');
    $('#pName').focus();
    return;
  }
  $('#lay').classList.remove('on');
  if (cible && cible.closest && cible.closest('#gMe')) {
    ouvrirFiche('me');
    return;
  }
  const g = cible && cible.closest && cible.closest('[data-id]');
  if (g) ouvrirFiche(g.dataset.id);
  else fermerFiche();
});
/** @type {(v: boolean) => void} */
const changerModeAjout = v => {
  modeAjout = v;
  $('#addBtn').setAttribute('aria-pressed', v);
  $('#addBtn').textContent = v ? 'Touchez la carte…' : 'Ajouter un point';
};

// modifiée depuis d'autres fichiers (un import ne peut pas être réaffecté)
/** @type {(v: 'from' | 'to' | null) => void} */
export const changerModeChoix = v => (modeChoix = v);
// en quittant la carte (téléphone) : fin du choix d'un lieu
ecouter('ecran', (pv, v) => {
  if (v === 'vMap' || GRAND_ECRAN.matches) return;
  modeChoix = null;
  $('#pickhint').classList.remove('on');
});
// Ajout de point : bouton et formulaire (posés une fois par initialiserToucherCarte(), appelée par js/main.js)
export function initialiserToucherCarte() {
  $('#addBtn').onclick = () => {
    changerModeAjout(!modeAjout);
    fermerFiche();
  };
  $('#fAdd').addEventListener('submit', (/** @type {any} */ e) => {
    e.preventDefault();
    const n = nomSur($('#pName').value, 40, '');
    if (!n || !pointEnAttente) return;
    mesPoints.push({
      id: 'm' + Date.now(),
      n,
      t: $('#pType').value,
      x: pointEnAttente.x,
      y: pointEnAttente.y,
      own: 1,
      ts: new Date().toLocaleDateString('fr-FR')
    });
    enregistrerChoix();
    signaler('mes-points');
    $('#dlgAdd').classList.remove('on');
    changerModeAjout(false);
  });
  $('#pCancel').onclick = () => $('#dlgAdd').classList.remove('on');
}
