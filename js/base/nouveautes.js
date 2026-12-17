// @ts-check
/*
 * Nouveautés de l'appli, la plus récente en premier : affichées dans Séjour › Nouveautés, et annoncées une fois
 * sur chaque téléphone après une mise à jour (js/appli/nouveautes.js).
 *
 * À compléter à chaque changement visible pour les utilisateurs, avant de l'envoyer sur main (voir
 * docs/developpement.md) : écrire pour le groupe, pas pour un développeur (« la météo se charge plus vite »,
 * pas « une seule requête »). Plusieurs changements du même jour vont dans la même entrée.
 * Le test « nouveautes » (tests/donnees.test.mjs) vérifie les dates et l'ordre.
 */

/**
 * @typedef {object} Nouveaute
 * @property {string} jour date de publication, AAAA-MM-JJ
 * @property {string[]} points ce qui change, une phrase courte chacun
 */

/** @type {Nouveaute[]} */
export const NOUVEAUTES = [
  {
    jour: '2026-12-17',
    points: [
      'Plan 2026-27 : Rosset et Traversée du Rogoney en bleu, Pitots et Myrtilles en vert jusqu’aux Brévières, Signal (Iseran) en noir.',
      'Aster, Épilobe et Œillet signalées comme naturides (noires non damées).',
      'Non-skieurs : case « À pied » dans Aller à… pour un trajet par les remontées ouvertes aux piétons, à leurs heures.',
      'Fiche d’une remontée : accès piéton (montée, descente, heures, gratuite ou non).',
      'Balmes, Bergerie, Buis, Dépôt et Lac Ouillette nommées sur la carte ; places des télésièges manquants ajoutées.',
      'Pistes et remontées fermées aujourd’hui grisées sur la carte et évitées par les trajets (bulletin officiel, avec du réseau).',
      'Fiche d’une piste ou d’une remontée : état du jour (ouverte, fermée, damée) et heure du bulletin.',
      'Chaque remontée a ses heures (Grande Motte 9 h 30 – 15 h 30, Vanoise 9 h 45 – 16 h…) : trajets et heure limite en tiennent compte.',
      'Temps de montée réel de chaque remontée : trajets plus justes.',
      'Séjour › Nouveautés : la liste des changements de l’appli, annoncée après chaque mise à jour.',
      'Premier lancement : la progression du téléchargement de la carte hors ligne s’affiche.',
      'Traces GPS et météo rangées à part : plus de place pour vos pistes faites et vos points.',
      'Météo chargée en une seule fois, plus rapide avec un réseau faible.',
      'Mise à jour de l’appli plus fiable quand le réseau de montagne est lent.',
      'Vue 3D mise à jour (version récente de three.js).',
      'L’appli est testée automatiquement avec le moteur de Safari, celui des iPhone.'
    ]
  },
  {
    jour: '2026-12-16',
    points: [
      'Survol 3D de l’itinéraire de la journée, en vitesse ×1, ×2 ou ×4.',
      'Navettes tracées le long des routes, et option « sans navette ».',
      'Mode essai : l’appli se croit pendant le séjour, pour la découvrir avant de partir.',
      '« Prêt à partir ? » la semaine avant le séjour ; rappel de sauvegarde.',
      'L’alerte de retour reste affichée jusqu’à « J’ai vu ».',
      'Écrans Carte, Aujourd’hui et Séjour simplifiés, sans doublons.',
      'L’heure de départ d’un trajet suit l’heure quand l’appli reste ouverte.',
      'Restaurants : lien vers les avis.',
      'Mise à jour de l’appli plus sûre : jamais au milieu d’un guidage GPS.'
    ]
  },
  {
    jour: '2026-12-15',
    points: [
      'Écran Aujourd’hui, et mise en page pour iPad et ordinateur.',
      'Rendez-vous à deux par lien, et météo de demain.',
      'Résumé du séjour en image à partager.',
      'Sauvegarde : exporter et importer ses données.',
      '« Le plus proche », dernière descente idéale, mode gants, planning de la semaine.',
      'Bouton « Version » en bas de Séjour pour chercher une mise à jour.'
    ]
  }
];
