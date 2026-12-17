/*
 * Point d'entrée : charge les modules de l'appli, de la couche de base jusqu'au démarrage.
 * Chaque module importe lui-même ce dont il a besoin ; cette liste fixe seulement l'ordre de chargement et
 * garantit que chaque module est chargé (certains ne font qu'installer des boutons).
 * (Les tests rendent ces modules accessibles depuis la page par eux-mêmes : voir exposer() dans tests/aide.mjs.)
 */
import './base/saison.js';
import './base/outils.js';
import './base/evenements.js';
import './base/stockage.js';
import './base/temps.js';
import './base/erreurs.js';
import './base/constantes.js';
import './base/plan-officiel.js';
import './logique/reseau.js';
import './logique/itineraire.js';
import './etat.js';
import './carte/geometrie.js';
import './carte/relief.js';
import './carte/panneau.js';
import './ecrans/navigation.js';
import './carte/deplacement.js';
import './carte/dessin.js';
import './carte/fonds.js';
import './carte/calques.js';
import './trajet/calcul.js';
import './trajet/navettes.js';
import './trajet/etapes.js';
import './meteo/meteo.js';
import './meteo/soleil-neige.js';
import './trajet/trace.js';
import './trajet/lieux.js';
import './gps/suivi.js';
import './gps/traces.js';
import './gps/guidage.js';
import './gps/alerte-retour.js';
import './gps/partage.js';
import './vue3d/vue-3d.js';
import './meteo/journee-calcul.js';
import './meteo/journee.js';
import './trajet/resultat.js';
import './ecrans/idees.js';
import './ski/plus-proche.js';
import './ski/derniere-descente.js';
import './ski/planning.js';
import './resume/fraicheur.js';
import './aujourdhui/demain.js';
import './aujourdhui/cartes.js';
import './aujourdhui/rendez-vous.js';
import './aujourdhui/pret.js';
import './aujourdhui/installation.js';
import './ecrans/chercher.js';
import './ecrans/carnet.js';
import './ecrans/reglages.js';
import './ecrans/affaires.js';
import './ecrans/sos.js';
import './resume/image.js';
import './donnees/essai.js';
import './donnees/sauvegarde.js';
import './donnees/onglets.js';
import './donnees/retour.js';
import './donnees/journal.js';
import './donnees/place.js';
import './donnees/fenetres.js';
import './carte/fiche.js';
import './aujourdhui/ecran.js';
import './appli/mise-a-jour.js';
import './demarrage.js';
