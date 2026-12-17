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
  // Heure de fermeture de chaque remontée (clé : son nom en minuscules sans accents), d'après le bulletin officiel
  // d'ouverture. Refaite par « npm run horaires » : à relancer peu avant le séjour (les horaires de mars sont plus
  // tardifs que ceux de décembre). Les heures des réglages du téléphone restent un plafond.
  // horaires:debut
  // Bulletin du 17/12/2026. Une remontée absente d'ici ferme à « fermeture » (ou « liaisons »).
  fermetures: {
    3000: '16:00',
    'aiguille percee': '16:15',
    almes: '16:40',
    'bellevarde express': '16:15',
    borsat: '16:30',
    'carpe diem': '16:15',
    cascade: '16:00',
    cema: '16:15',
    centre: '16:50',
    'combe folle': '16:30',
    cugnai: '16:00',
    daille: '16:30',
    fornet: '16:30',
    fresse: '16:15',
    funival: '16:30',
    glacier: '16:15',
    'grand huit': '16:10',
    'grand pre': '16:15',
    'grande motte': '15:30',
    laisinant: '16:15',
    lanche: '16:45',
    lanches: '16:15',
    lavachet: '16:40',
    leissieres: '16:15',
    'loyes express': '16:25',
    'madeleine express': '16:25',
    'manchet express': '16:15',
    merles: '16:20',
    'mont blanc': '16:15',
    montet: '16:00',
    olympique: '16:30',
    palafour: '16:30',
    pam: '16:45',
    paquis: '16:30',
    'perce-neige': '16:00',
    pim: '16:45',
    poum: '16:45',
    pyramides: '16:15',
    replat: '16:30',
    rogoney: '17:10',
    rosset: '16:40',
    'savonnette 1': '16:45',
    'savonnette 2': '16:45',
    'signal 1': '16:15',
    'signal 2': '16:15',
    slalom: '16:15',
    'snow park': '16:15',
    solaise: '16:30',
    'tapis 1 tignes 1800': '16:40',
    'tapis 2 tignes 1800': '16:40',
    'tcd10 des boisses': '16:30',
    'tcd8 des brevieres': '16:40',
    'tkd1 chardonnet': '16:30',
    'tkd1 col du palet': '16:15',
    'tke grande parei': '16:45',
    tommeuses: '16:30',
    toviere: '16:30',
    'ts fontaine': '16:45',
    'tsd6 aiguille rouge': '16:30',
    'tsd6 bollin': '16:40',
    'tsd6 chaudannes': '16:30',
    'tsd6 grattalu': '16:15',
    'tsd6 marais': '16:15',
    'tsd6 tichot': '16:30',
    tufs: '16:30',
    'val claret': '16:40',
    "vallon de l'iseran": '16:15',
    vanoise: '16:00',
    village: '17:00'
  },
  // horaires:fin
  // Dernière navette gratuite prise en compte par le calcul de trajet
  navettes: '19:00',
  // Train violet : heures de départ (horaires publiés par Val d'Isère)
  trainViolet: {
    versVal: ['08:15', '08:45', '11:00', '14:30', '16:35', '17:35', '18:30'], // Tignes 1800 → Val d'Isère
    versTignes: ['08:05', '08:35', '10:50', '14:20', '16:25', '17:25', '18:20'] // Val d'Isère → Tignes 1800
  }
};
