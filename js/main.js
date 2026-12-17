/*
 * Point d'entrée : charge les modules de l'appli dans l'ordre des numéros. Chaque module importe ce dont il a
 * besoin ; au chargement, ils ne lisent que la couche de base (00 saison, 01 outils, 02 constantes), qui
 * n'importe aucun fichier suivant : les dépendances circulaires entre écrans restent sans danger.
 *
 * (Les tests rendent ces modules accessibles depuis la page par eux-mêmes : voir exposer() dans
 * tests/aide.mjs. Rien ici ne sert qu'aux tests.)
 */
import './00-saison.js';
import './01-outils.js';
import './02-constantes.js';
import './03-plan-officiel.js';
import './04-etat.js';
import './05-carte.js';
import './06-trajet.js';
import './07-vues.js';
import './08-vue-3d.js';
import './09-meteo-soleil.js';
import './10-gps.js';
import './11-carnet.js';
import './12-aujourdhui.js';
import './13-resume.js';
import './14-donnees.js';
import './15-outils-ski.js';
