/* ================= Plusieurs onglets ouverts =================
 * Chaque onglet réécrit toutes les pistes faites, favoris et points : sans resynchronisation,
 * le dernier onglet qui enregistre effacerait ce que l'autre vient d'ajouter. */
import { signaler } from '../base/evenements.js';
import { objet, tableau } from '../base/outils.js';
import { lire } from '../base/stockage.js';
import { dessinerFaites, dessinerPoints } from '../carte/dessin.js';
import { afficherListe } from '../ecrans/chercher.js';
import { afficherIdees } from '../ecrans/idees.js';
import { afficherSejour } from '../ecrans/reglages.js';
import {
  changerFaites,
  changerFAITES_LE,
  changerFavoris,
  changerMesPoints,
  JOURNEE,
  lireFaitesLe,
  nettoyerPoints,
  parId
} from '../etat.js';
import { ENREGISTREMENT } from '../gps/suivi.js';
import { afficherListeJournee } from '../meteo/journee.js';
import { remplirLieux } from '../trajet/lieux.js';
import { CLES_NON_SAUVEGARDEES } from './sauvegarde.js';
let DONNEES_PERIMEES = false;
function relireStockage() {
  const ids = v => tableau(v).filter(i => typeof i === 'string');
  changerFaites(new Set(ids(lire('tvi3.done', []))));
  changerFavoris(new Set(ids(lire('tvi3.fav', []))));
  changerMesPoints(nettoyerPoints(lire('tvi3.pois', [])));
  changerFAITES_LE(lireFaitesLe());
  JOURNEE.list = tableau(objet(lire('tvi3.day', {})).list)
    .filter(id => parId[id])
    .slice(0, 14);
  dessinerPoints();
  dessinerFaites();
  afficherListe();
  afficherSejour();
  afficherIdees();
  afficherListeJournee();
  remplirLieux();
  signaler('aujourdhui');
}
window.addEventListener('storage', e => {
  if (!e.key || !e.key.startsWith('tvi3.') || CLES_NON_SAUVEGARDEES.has(e.key)) return;
  // onglet en arrière-plan : on recharge tout quand il revient (sauf GPS en cours) ; sinon on resynchronise
  if (document.hidden && !ENREGISTREMENT) DONNEES_PERIMEES = true;
  else relireStockage();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden || !DONNEES_PERIMEES) return;
  DONNEES_PERIMEES = false;
  location.reload();
});
