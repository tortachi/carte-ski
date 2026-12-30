// @ts-check
/*
 * « Coller un lien reçu » : sur iPhone, un lien reçu s'ouvre dans Safari, qui ne partage pas ses données avec l'appli
 * installée. On copie donc le message, et l'appli y trouve la journée, le rendez-vous ou le point.
 */
import { $, avertir } from '../base/outils.js';
import { GUIDAGE } from '../etat.js';
import { lienRecu } from '../logique/lien.js';
import { lireJourneeRecue } from '../trajet/journee-donnees.js';
/** true si un lien de l'appli a été trouvé. @type {(texte: string) => boolean} */
function utiliser(texte) {
  const l = lienRecu(texte, location.origin + location.pathname);
  if (!l) return false;
  $('#dlgColler').classList.remove('on');
  if (l.journee) lireJourneeRecue(l.journee);
  // rendez-vous ou point : lus au démarrage de l'appli, qui redémarre (l'enregistrement d'une trace reprend seul)
  else if (GUIDAGE) avertir('Arrêtez d’abord le guidage : ce lien redémarre l’appli');
  else location.assign(location.pathname + l.recherche);
  return true;
}
/** @type {(erreur?: string) => void} */
function demanderTexte(erreur = '') {
  $('#collerErr').textContent = erreur;
  $('#collerErr').hidden = !erreur;
  $('#dlgColler').classList.add('on');
  $('#collerT').focus();
}
async function coller() {
  $('#collerT').value = '';
  let texte;
  try {
    texte = await navigator.clipboard.readText();
  } catch (e) {
    return demanderTexte(); // refusé, ou pas permis par ce navigateur : on colle à la main
  }
  if (!utiliser(texte))
    demanderTexte('Pas de lien de l’appli dans ce que vous avez copié. Copiez tout le message reçu.');
}
// Boutons, posés une fois par initialiserCollerLien() (appelée par js/main.js)
export function initialiserCollerLien() {
  $('#coller').onclick = coller;
  $('#collerX').onclick = () => $('#dlgColler').classList.remove('on');
  $('#fColler').addEventListener('submit', (/** @type {Event} */ e) => {
    e.preventDefault();
    if (!utiliser($('#collerT').value))
      demanderTexte('Pas de lien de l’appli dans ce texte. Collez tout le message reçu.');
  });
}
