/*
 * Point d'entrée : charge les modules de l'appli dans l'ordre des numéros. Chaque module importe ce dont il a
 * besoin ; au chargement, ils ne lisent que la couche de base (00 saison, 01 outils, 02 constantes), qui
 * n'importe aucun fichier suivant : les dépendances circulaires entre écrans restent sans danger.
 *
 * Sous un navigateur piloté par les tests (navigator.webdriver), les noms exportés sont aussi exposés sur
 * window, pour que les tests lisent et modifient l'état comme avant (une variable modifiable passe par sa
 * fonction setX).
 */
import * as m00 from './00-saison.js';
import * as m01 from './01-outils.js';
import * as m02 from './02-constantes.js';
import * as m03 from './03-plan-officiel.js';
import * as m04 from './04-etat.js';
import * as m05 from './05-carte.js';
import * as m06 from './06-trajet.js';
import * as m07 from './07-vues.js';
import * as m08 from './08-vue-3d.js';
import * as m09 from './09-meteo-soleil.js';
import * as m10 from './10-gps.js';
import * as m11 from './11-carnet.js';
import * as m12 from './12-aujourdhui.js';
import * as m13 from './13-resume.js';
import * as m14 from './14-donnees.js';
import * as m15 from './15-outils-ski.js';
import * as reseau from './logique/reseau.js';
import * as itineraire from './logique/itineraire.js';

if (navigator.webdriver)
  for (const m of [m00, m01, m02, m03, m04, m05, m06, m07, m08, m09, m10, m11, m12, m13, m14, m15, reseau, itineraire])
    for (const n of Object.keys(m)) {
      const set = m['set' + n[0].toUpperCase() + n.slice(1)];
      try {
        Object.defineProperty(window, n, {
          configurable: true,
          get: () => m[n],
          set: set ? v => set(v) : () => console.error('test : ' + n + ' ne se modifie pas de l’extérieur')
        });
      } catch {
        console.error('test : ' + n + ' masqué par un nom du navigateur');
      }
    }
