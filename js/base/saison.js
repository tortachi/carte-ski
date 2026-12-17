// @ts-check
/*
 * Réglages de la saison : le seul fichier à revoir chaque hiver (ou pour un nouveau séjour).
 * Heures au format « HH:MM ». Les heures de fermeture et les dates du séjour sont des valeurs
 * par défaut : chacun peut les changer dans Séjour › Réglages, ce choix est gardé sur son téléphone.
 */
export const SAISON = {
  nom: '2026-27',
  // Maison proposée (une seule fois par téléphone, modifiable ensuite dans Séjour › Réglages).
  // Le dépôt est public : n'y mettez pas votre propre logement, réglez-le dans l'appli sur votre téléphone.
  // null = chacun choisit sa maison (La Daille par défaut).
  maison: null,
  // Dates du séjour proposées par défaut (premier et dernier jour de ski)
  sejour: { du: '2027-03-20', au: '2027-03-27' },
  // Jour pour lequel sont calculés les calques d'ombre (sun/) : le milieu du séjour. Après l'avoir changé,
  // refaire les calques avec « npm run soleil » (l'ombre d'une montagne change avec la hauteur du soleil).
  calquesSoleil: '2027-03-23',
  // Ouverture des remontées : avant cette heure, le calcul de trajet attend l'ouverture
  ouverture: '08:45',
  // Après cette heure (ou avant l'ouverture), le départ proposé par défaut est 9:00
  departMax: '16:30',
  // Fermeture par défaut des liaisons Val d'Isère ↔ Tignes et des autres remontées
  liaisons: '16:15',
  fermeture: '16:45',
  // Dernière navette gratuite prise en compte par le calcul de trajet
  navettes: '19:00',
  // Train violet : heures de départ (horaires publiés par Val d'Isère)
  trainViolet: {
    versVal: ['08:15', '08:45', '11:00', '14:30', '16:35', '17:35', '18:30'], // Tignes 1800 → Val d'Isère
    versTignes: ['08:05', '08:35', '10:50', '14:20', '16:25', '17:25', '18:20'] // Val d'Isère → Tignes 1800
  }
};
