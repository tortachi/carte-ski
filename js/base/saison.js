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
  liaisons: '16:30',
  fermeture: '16:45',
  // Fermeture remontée par remontée, côté Tignes (identifiants de data.json) : heures du bulletin du 18 décembre
  // 2026. Elles servent sans état en direct (pas de réseau, état trop ancien, mode essai) ; un état récent les
  // remplace. Une heure plus tôt dans les réglages reste prioritaire. Une remontée absente (tout Val d'Isère)
  // garde les deux heures ci-dessus.
  fermetures: {
    'l:grande motte': '15:30',
    'l:toviere': '16:30',
    'l:perce-neige': '16:00',
    'l:vanoise': '16:00',
    'l:grand huit': '16:10',
    'l:aiguille percee': '16:15',
    'l:fresse': '16:15',
    'l:lanches': '16:15',
    'l:tkd1 col du palet': '16:15',
    'l:tsd6 grattalu': '16:15',
    'l:merles': '16:20',
    'l:combe folle': '16:30',
    'l:palafour': '16:30',
    'l:paquis': '16:30',
    'l:replat': '16:30',
    'l:tcd10 des boisses': '16:30',
    'l:tkd1 chardonnet': '16:30',
    'l:tommeuses': '16:30',
    'l:tsd6 aiguille rouge': '16:30',
    'l:tsd6 chaudannes': '16:30',
    'l:tsd6 tichot': '16:30',
    'l:tsd6 marais': '16:15',
    'l:tsf3 col des ves': '15:45',
    'l:tufs': '16:30',
    'l:almes': '16:40',
    'l:lavachet': '16:40',
    'l:rosset': '16:40',
    'l:tapis 1 tignes 1800': '16:40',
    'l:tapis 2 tignes 1800': '16:40',
    'l:tcd8 des brevieres': '16:40',
    'l:tsd6 bollin': '16:40',
    'l:val claret': '16:40',
    'l:tke grande parei': '16:45',
    'l:centre': '16:50'
  },
  // Dernière navette gratuite prise en compte par le calcul de trajet
  navettes: '19:00',
  // Train violet : heures de départ (horaires publiés par Val d'Isère)
  trainViolet: {
    versVal: ['08:15', '08:45', '11:00', '14:30', '16:35', '17:35', '18:30'], // Tignes 1800 → Val d'Isère
    versTignes: ['08:05', '08:35', '10:50', '14:20', '16:25', '17:25', '18:20'] // Val d'Isère → Tignes 1800
  }
};
