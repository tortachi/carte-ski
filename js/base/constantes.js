/*
 * Données fixes de l'appli : projection lon/lat -> coordonnées carte (PRJ ; 1 unité = 10 m),
 * villages, couleurs et niveaux des pistes, types de points, notes, points ajoutés à la main,
 * itinéraires « Idées de journées ». Les horaires de la saison sont dans js/base/saison.js.
 */
import { toMin } from './outils.js';
import { SAISON } from './saison.js';
import { nowMin } from './temps.js';
/* ================= Constantes ================= */
// Horaires de la saison (js/base/saison.js), convertis en minutes depuis minuit
export const OPEN = toMin(SAISON.ouverture),
  DEP_MAX = toMin(SAISON.departMax),
  BUS_END = toMin(SAISON.navettes);
// heure de départ proposée : maintenant, ou 9:00 hors des heures de ski
export const depDefault = () => {
  const m = nowMin();
  return m < OPEN || m > DEP_MAX ? 540 : m;
};
// emprise de la carte (longitudes ouest et est, latitudes sud et nord)
export const BB = [6.84, 7.11, 45.385, 45.535];
export const KX = 7808.063,
  KY = 11114;
export const PRJ = (lo, la) => [+((lo - 6.85) * KX).toFixed(1), +((45.53 - la) * KY).toFixed(1)];
export const VIL = [
  ["Val d'Isère", 1003, 906],
  ['La Daille', 890, 765],
  ['Le Fornet', 1257, 880],
  ['Tignes Le Lac', 425, 705],
  ['Val Claret', 380, 850],
  ['Le Lavachet', 520, 630],
  ['Tignes 1800', 590, 355],
  ['Les Brévières', 570, 250],
  ["Col de l'Iseran", 1407, 1240],
  ['Grande Motte', 190, 1305]
];
export const CN = { v: 'Verte', b: 'Bleue', r: 'Rouge', n: 'Noire', f: 'Naturide' };
export const CC = { v: 'var(--v)', b: 'var(--b)', r: 'var(--r)', n: '#111', f: '#555' };
export const RK = { v: 0, b: 1, r: 2, n: 3, f: 4 };
// niveau exigé pour emprunter une piste : les naturides du plan officiel (noires non damées) comptent comme des noires
export const rkP = p => (p.nat ? 3 : RK[p.c]);
export const PT = {
  resto: ['#8a3ffc', 'R', 'Restaurant'],
  pique: ['#2e7d32', 'P', 'Pique-nique'],
  banc: ['#6d8b74', 'B', 'Banc'],
  abri: ['#6d8b74', 'A', 'Abri'],
  vue: ['#0e8a7e', 'V', 'Point de vue'],
  info: ['#ff8a00', '!', 'Info pratique'],
  pic: ['#7a8792', '▲', 'Sommet'],
  photo: ['#c2185b', 'Ph', 'Spot photo'],
  rdv: ['#0e4a5c', 'RV', 'Rendez-vous'],
  serv: ['#0e4a5c', 'i', 'Services']
};
export const GR = { backcountry: 'non damée', mogul: 'bosses', classic: 'damée' };
export const NOTES = {
  'face de bellevarde': 'Piste de la descente olympique hommes de 1992. Pente maxi annoncée 71 %.',
  'coupe du monde': 'Tracé de la piste Coupe du monde « OK » (Oreiller-Killy), qui arrive à La Daille.',
  ok: 'Piste Coupe du monde « OK » (Oreiller-Killy), arrivée à La Daille.',
  orange: "Rouge qui part au même endroit que la OK, au-dessus de l'arrivée du Funival.",
  'epaule du charvet': "Noire à bosses, réservée aux bons skieurs. Peut fermer en cas de risque d'avalanche.",
  'piste s': 'Noire naturide du secteur Solaise : balisée, sécurisée, non damée.',
  foret: 'Naturide du Fornet (noire non damée, balisée et sécurisée), dans les arbres.',
  trolles: 'Ancien nom de la piste Johan Clarey.',
  sache:
    "La plus longue noire du domaine selon le plan officiel : environ 10 km et 1 200 m de dénivelé jusqu'aux Brévières. Pas toujours damée. OSM ne nomme qu'une partie du tracé.",
  leisse: 'Naturide du glacier de la Grande Motte : balisée, sécurisée, non damée.',
  'johan clarey': 'Noire de Tovière vers Tignes Le Lac, anciennement « Trolles ».',
  'vallons de la sache': 'Itinéraire hors-piste : DVA, pelle, sonde et idéalement un guide.'
};
export const LNOTES = {
  borsat: 'Liaison vers Tignes. Restaurant Les Marmottes au départ.',
  toviere: "Liaison Tignes Le Lac ↔ sommet de Tovière, vers Val d'Isère. Point photo au sommet (avec votre forfait).",
  'grande motte': "Téléphérique jusqu'à 3 456 m, point culminant du domaine.",
  'aiguille percee': 'Télésiège 6 places débrayable (2025-26).',
  'tcd10 des boisses': "Point photo à l'arrivée (avec votre forfait).",
  olympique: "Du village au Rocher de Bellevarde. Les piétons peuvent faire l'aller-retour.",
  'perce-neige': "Funiculaire jusqu'au glacier (3 032 m, restaurant Le Panoramic). Point photo à l'arrivée.",
  merles: "Snowpark en haut du télésiège ; Phototrap juste avant l'arrivée.",
  "vallon de l'iseran": "Nouvelle télécabine mise en service pour l'hiver 2024-25."
};
export const LINK = new Set(['toviere', 'fresse', 'tufs', 'tommeuses', 'borsat']);
/* Prix des restaurants d'altitude, pour un plat : 1 = moins de 20 €, 2 = 20 à 30 €, 3 = 30 à 45 €,
 * 4 = plus de 45 €. Clé : nom du restaurant en minuscules, sans accents (voir key). À remplir seulement
 * avec une information vérifiée (carte du restaurant, ticket) : null = non renseigné, rien n'est affiché.
 * L'appli l'affiche comme indicatif. */
export const RESTO_PRIX = {
  edelweiss: null,
  'le signal': null,
  "l'alpage": null,
  "gigi val d'isere": null,
  'le panoramic': null,
  'folie douce / la fruitiere': null,
  'le refuge de solaise': null,
  'les marmottes': null,
  'le palet': null
};
export const PRIX_TXT = ['', '€ · moins de 20 € le plat', '€€ · 20 à 30 €', '€€€ · 30 à 45 €', '€€€€ · plus de 45 €'];
// Avis (Google Maps) : recherche par nom et station ; les villages de Tignes sont à l'ouest de x = 740
export const avisURL = o =>
  'https://www.google.com/maps/search/?api=1&query=' +
  encodeURIComponent(`${o.n} ${o.x < 740 ? 'Tignes' : "Val d'Isère"} restaurant`);
export const EXTRA = [
  [
    'x2',
    'Folie Douce / La Fruitière',
    'resto',
    6.94331,
    45.45701,
    "Restaurants et après-ski à l'arrivée de la télécabine de La Daille (2 300 m)."
  ],
  [
    'x12',
    'Le Refuge de Solaise',
    'resto',
    6.99258,
    45.43475,
    "Hôtel-restaurant au sommet de Solaise, à 2 551 m, dans l'ancienne gare du téléphérique."
  ],
  [
    'x13',
    'Les Marmottes',
    'resto',
    6.93815,
    45.44924,
    "Self-service au départ du télésiège du Borsat, au carrefour Val d'Isère / Tignes."
  ],
  [
    'x14',
    'Le Palet',
    'resto',
    6.88162,
    45.45195,
    "Restaurant d'altitude au télésiège de Grattalu (2 431 m). Position : départ du télésiège."
  ],
  ['x15', 'Sommet de Tovière', 'photo', 6.91962, 45.45581, 'Point photo officiel : déclenchez-le avec votre forfait.'],
  [
    'x16',
    'Arrivée télécabine des Boisses',
    'photo',
    6.9151,
    45.49029,
    'Point photo officiel : déclenchez-le avec votre forfait.'
  ],
  [
    'x18',
    'Arrivée du funiculaire Perce-Neige',
    'photo',
    6.8912,
    45.4234,
    'Point photo officiel : déclenchez-le avec votre forfait.'
  ],
  ['x6', 'Aiguille Percée', 'photo', 6.89018, 45.48352, 'Le rocher troué, à voir de près selon le plan officiel.'],
  [
    'x17',
    'Snowpark (télésiège des Merles)',
    'info',
    6.87608,
    45.45977,
    "Snowpark de Tignes en haut du télésiège des Merles. Phototrap juste avant l'arrivée."
  ]
];
export const LVN = ['', 'bleu', 'rouge', 'noir'];
