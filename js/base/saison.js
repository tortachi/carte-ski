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
  // Heures d'ouverture et de fermeture de chaque remontée (clé : son nom en minuscules sans accents), d'après le
  // bulletin officiel d'ouverture. Refaites par « npm run horaires » : à relancer peu avant le séjour (les horaires
  // de mars sont plus tardifs que ceux de décembre). Les heures des réglages du téléphone restent un plafond, et
  // l'état du jour (js/logique/etat-direct.js), quand le téléphone l'a reçu, passe avant.
  // horaires:debut
  // Bulletin du 17/12/2026. Une remontée absente d'ici suit « ouverture » et « fermeture » (ou « liaisons »).
  horaires: {
    3000: ['09:30', '16:00'],
    'aiguille percee': ['09:15', '16:15'],
    almes: ['09:00', '16:40'],
    'bellevarde express': ['09:00', '16:15'],
    borsat: ['09:10', '16:30'],
    'carpe diem': ['09:15', '16:15'],
    cascade: ['09:20', '16:00'],
    cema: ['09:20', '16:15'],
    centre: ['09:00', '16:50'],
    'combe folle': ['09:15', '16:30'],
    cugnai: ['09:30', '16:00'],
    daille: ['09:00', '16:30'],
    fornet: ['09:00', '16:30'],
    fresse: ['09:15', '16:15'],
    funival: ['08:50', '16:30'],
    glacier: ['09:10', '16:15'],
    'grand huit': ['09:15', '16:10'],
    'grand pre': ['09:10', '16:15'],
    'grande motte': ['09:30', '15:30'],
    laisinant: ['09:00', '16:15'],
    lanche: ['09:00', '16:45'],
    lanches: ['09:15', '16:15'],
    lavachet: ['09:00', '16:40'],
    leissieres: ['09:15', '16:15'],
    'loyes express': ['09:10', '16:25'],
    'madeleine express': ['09:10', '16:25'],
    'manchet express': ['09:30', '16:15'],
    merles: ['09:10', '16:20'],
    'mont blanc': ['09:10', '16:15'],
    montet: ['09:30', '16:00'],
    olympique: ['09:00', '16:30'],
    palafour: ['09:00', '16:30'],
    pam: ['09:20', '16:45'],
    paquis: ['09:00', '16:30'],
    'perce-neige': ['09:00', '16:00'],
    pim: ['09:20', '16:45'],
    poum: ['09:20', '16:45'],
    pyramides: ['09:05', '16:15'],
    replat: ['09:00', '16:30'],
    rogoney: ['09:30', '17:10'],
    rosset: ['09:00', '16:40'],
    'savonnette 1': ['09:15', '16:45'],
    'savonnette 2': ['09:15', '16:45'],
    'signal 1': ['09:15', '16:15'],
    'signal 2': ['09:15', '16:15'],
    slalom: ['09:00', '16:15'],
    'snow park': ['09:00', '16:15'],
    solaise: ['09:00', '16:30'],
    'tapis 1 tignes 1800': ['09:00', '16:40'],
    'tapis 2 tignes 1800': ['09:00', '16:40'],
    'tcd10 des boisses': ['09:00', '16:30'],
    'tcd8 des brevieres': ['09:00', '16:40'],
    'tkd1 chardonnet': ['09:00', '16:30'],
    'tkd1 col du palet': ['09:10', '16:15'],
    'tke grande parei': ['09:00', '16:45'],
    tommeuses: ['09:15', '16:30'],
    toviere: ['09:00', '16:30'],
    'ts fontaine': ['09:00', '16:45'],
    'tsd6 aiguille rouge': ['09:05', '16:30'],
    'tsd6 bollin': ['09:00', '16:40'],
    'tsd6 chaudannes': ['09:00', '16:30'],
    'tsd6 grattalu': ['09:10', '16:15'],
    'tsd6 marais': ['09:25', '16:15'],
    'tsd6 tichot': ['09:00', '16:30'],
    tufs: ['09:00', '16:30'],
    'val claret': ['09:00', '16:40'],
    "vallon de l'iseran": ['09:05', '16:15'],
    vanoise: ['09:45', '16:00'],
    village: ['08:50', '17:00']
  },
  // horaires:fin
  // Dernière navette gratuite prise en compte par le calcul de trajet
  navettes: '19:00',
  // Remontées ouvertes aux piétons (forfait piéton), d'après tignes.net et valdisere.com, hiver 2026-27.
  // Clé : nom de la remontée en minuscules sans accents. h : [première montée, dernière montée, dernière descente]
  // pour chaque période (sans h : heures de la remontée) ; m : à la montée seulement ; g : gratuite.
  pietons: {
    periodes: [
      ['2026-11-21', '2027-02-05'],
      ['2027-02-06', '2027-05-02']
    ],
    remontees: {
      // Tignes
      'perce-neige': {
        h: [
          ['09:00', '15:00', '16:30'],
          ['09:00', '15:30', '17:00']
        ]
      },
      'grande motte': {
        h: [
          ['09:30', '15:00', '15:30'],
          ['09:30', '15:30', '16:15']
        ]
      },
      'tsd6 chaudannes': {
        h: [
          ['09:00', '15:30', '16:30'],
          ['09:00', '16:00', '17:00']
        ]
      },
      'tsd6 aiguille rouge': {
        h: [
          ['09:05', '16:00', '16:15'],
          ['09:05', '16:30', '16:45']
        ]
      },
      'tcd10 des boisses': {
        h: [
          ['09:00', '15:30', '16:30'],
          ['09:00', '16:00', '17:00']
        ]
      },
      'tcd8 des brevieres': {
        h: [
          ['09:00', '16:40', '16:40'],
          ['09:00', '17:10', '17:10']
        ],
        g: 1
      },
      toviere: {
        h: [
          ['09:00', '15:30', '16:30'],
          ['09:00', '16:00', '17:00']
        ]
      },
      'tsd6 bollin': {
        h: [
          ['09:00', '16:40', '16:40'],
          ['09:00', '17:10', '17:10']
        ],
        g: 1
      },
      'tsd6 tichot': {
        h: [
          ['09:00', '15:30', '16:30'],
          ['09:00', '16:00', '17:00']
        ]
      },
      // Val d'Isère
      olympique: {},
      'bellevarde express': {},
      solaise: {},
      pim: {},
      pam: {},
      poum: {},
      'manchet express': { m: 1 },
      fornet: {},
      "vallon de l'iseran": {},
      cascade: {},
      cema: { m: 1 },
      daille: {},
      funival: {}
    }
  },
  // Train violet : heures de départ (horaires publiés par Val d'Isère)
  trainViolet: {
    versVal: ['08:15', '08:45', '11:00', '14:30', '16:35', '17:35', '18:30'], // Tignes 1800 → Val d'Isère
    versTignes: ['08:05', '08:35', '10:50', '14:20', '16:25', '17:25', '18:20'] // Val d'Isère → Tignes 1800
  }
};
