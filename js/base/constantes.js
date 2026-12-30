// @ts-check
/*
 * Données fixes de l'appli : projection lon/lat -> coordonnées carte (projeter ; 1 unité = 10 m),
 * villages, couleurs et niveaux des pistes, types de points, notes, points ajoutés à la main,
 * itinéraires « Idées de journées ». Les horaires de la saison sont dans js/base/saison.js.
 */
import { enMinutes } from './outils.js';
import { SAISON } from './saison.js';
import { minutesMaintenant } from './temps.js';
/* ================= Constantes ================= */
// Horaires de la saison (js/base/saison.js), convertis en minutes depuis minuit
export const OUVERTURE = enMinutes(SAISON.ouverture),
  DEPART_MAX = enMinutes(SAISON.departMax),
  FIN_NAVETTES = enMinutes(SAISON.navettes);
// heures de fermeture propres à une remontée (id de data.json -> minutes)
export const FERMETURES = new Map(Object.entries(SAISON.fermetures).map(([id, h]) => [id, enMinutes(h)]));
// dernier accès des piétons, s'il est plus tôt (id de data.json -> minutes)
export const FERMETURES_PIETONS = new Map(
  Object.entries(SAISON.fermeturesPietons).map(([id, h]) => [id, enMinutes(h)])
);
// heure de départ proposée : maintenant, ou 9:00 hors des heures de ski
export const departParDefaut = () => {
  const m = minutesMaintenant();
  return m < OUVERTURE || m > DEPART_MAX ? 540 : m;
};
// emprise de la carte (longitudes ouest et est, latitudes sud et nord)
export const CADRE_GEO = [6.84, 7.11, 45.385, 45.535];
export const METRES_PAR_LON = 7808.063,
  METRES_PAR_LAT = 11114;
/** @type {(lo: number, la: number) => [number, number]} */
export const projeter = (lo, la) => [
  +((lo - 6.85) * METRES_PAR_LON).toFixed(1),
  +((45.53 - la) * METRES_PAR_LAT).toFixed(1)
];
/** @type {[nom: string, x: number, y: number][]} */
export const VILLAGES_CARTE = [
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
// Trois niveaux au-dessus de la rouge, du plus sûr au moins sûr :
//   n noire : balisée, sécurisée et surveillée par les pisteurs ;
//   f naturide : itinéraire du plan officiel (PLAN_NATURIDE), balisé et en partie sécurisé, jamais damé ;
//   h hors-piste : tracé OpenStreetMap seulement, ni balisé, ni sécurisé, ni surveillé.
/** @type {Record<string, string>} */
export const NOM_COULEUR = { v: 'Verte', b: 'Bleue', r: 'Rouge', n: 'Noire', f: 'Naturide', h: 'Hors-piste' };
// nom d'un groupe de pistes (listes, calques, filtres)
/** @type {Record<string, string>} */
export const NOM_GROUPE = { v: 'Vertes', b: 'Bleues', r: 'Rouges', n: 'Noires', f: 'Naturides', h: 'Hors-piste' };
// ce que garantit chaque niveau, affiché sur la fiche des pistes noires, naturides et hors-piste
/** @type {Record<string, string>} */
export const SECURITE = {
  n: 'Piste noire : balisée, sécurisée et surveillée par les pisteurs.',
  f: 'Naturide du plan officiel : balisée et en partie sécurisée, mais jamais damée. Vérifier son ouverture.',
  h: 'Hors-piste (tracé OpenStreetMap) : ni balisé, ni sécurisé, ni surveillé. DVA, pelle, sonde, jamais seul, idéalement avec un guide.'
};
/** @type {Record<string, string>} */
export const CSS_COULEUR = { v: 'var(--v)', b: 'var(--b)', r: 'var(--r)', n: '#111', f: 'var(--nat)', h: 'var(--h)' };
/** @type {Record<string, number>} */
const RANG_COULEUR = { v: 0, b: 1, r: 2, n: 3, f: 3, h: 4 };
// niveau exigé pour emprunter une piste : les naturides comptent comme des noires ; le hors-piste (4) n'est jamais
// proposé par le calcul de trajet (niveau 3 au plus)
/** @type {(p: { c: string, nat?: unknown }) => number} */
export const rangPiste = p => (p.nat ? 3 : RANG_COULEUR[p.c]);
/** Type de point : [couleur, lettre, nom]. @type {Record<string, [couleur: string, lettre: string, nom: string]>} */
export const TYPES_POINTS = {
  resto: ['#8a3ffc', 'R', 'Restaurant'],
  pique: ['#2e7d32', 'PN', 'Pique-nique'],
  banc: ['#6d8b74', 'B', 'Banc'],
  abri: ['#6d8b74', 'A', 'Abri'],
  vue: ['#0e8a7e', 'V', 'Point de vue'],
  info: ['#ff8a00', '!', 'Info pratique'],
  pic: ['#7a8792', '▲', 'Sommet'],
  photo: ['#c2185b', 'Ph', 'Spot photo'],
  rdv: ['#0e4a5c', 'RV', 'Rendez-vous'],
  serv: ['#0e4a5c', 'i', 'Services'],
  sante: ['#c62828', '+', 'Santé'],
  loc: ['#5d4037', 'L', 'Location de skis'],
  park: ['#b34700', 'SP', 'Snowpark'],
  com: ['#00695c', 'C', 'Alimentation'],
  dab: ['#37474f', '€', 'Billets'],
  stat: ['#1a56b0', 'P', 'Parking'],
  util: ['#455a64', 'i', 'Service'],
  // le caractère invisible \uFE0E garde un cœur blanc au lieu de l'emoji rouge
  dae: ['#1b7a3d', '♥\uFE0E', 'Défibrillateur']
};
// Types de cuisine d'OpenStreetMap (en anglais) ; un type absent d'ici s'affiche tel quel
/** @type {Record<string, string>} */
const CUISINES = {
  regional: 'régionale',
  french: 'française',
  pizza: 'pizzas',
  crepe: 'crêpes',
  burger: 'burgers',
  italian: 'italienne',
  chicken: 'poulet',
  asian: 'asiatique',
  lebanese: 'libanaise',
  sushi: 'sushis',
  savoyard: 'savoyarde',
  sandwich: 'sandwichs',
  japanese: 'japonaise',
  chinese: 'chinoise',
  thai: 'thaïlandaise',
  indian: 'indienne',
  mexican: 'mexicaine',
  international: 'internationale'
};
/** @param {string} cu types séparés par des points-virgules */
export const cuisineTexte = cu =>
  cu
    .split(';')
    .map(c => CUISINES[c.trim()] || c.trim().replace(/_/g, ' '))
    .filter(Boolean)
    .join(', ');
/** @type {Record<string, string>} */
export const TYPES_DAMAGE = { backcountry: 'non damée', mogul: 'bosses', classic: 'damée' };
/** @type {Record<string, string>} */
export const NOTES_PISTES = {
  'face de bellevarde': 'Piste de la descente olympique hommes de 1992. Pente maxi annoncée 71 %.',
  'stade olympique':
    "Bas de la Face de Bellevarde, jusqu'au village. Limite entre les deux placée au départ de Joseray, d'après le plan officiel.",
  myrtilles: 'Suit la route des Ruines, de Tignes 1800 aux Brévières.',
  'coupe du monde': 'Tracé de la piste Coupe du monde « OK » (Oreiller-Killy), qui arrive à La Daille.',
  ok: 'Piste Coupe du monde « OK » (Oreiller-Killy), arrivée à La Daille.',
  orange: "Rouge qui part au même endroit que la OK, au-dessus de l'arrivée du Funival.",
  'epaule du charvet': "Noire à bosses, réservée aux bons skieurs. Peut fermer en cas de risque d'avalanche.",
  'piste s': 'Noire naturide du secteur Solaise.',
  foret: 'Naturide du Fornet, dans les arbres.',
  trolles: 'Ancien nom de la piste Johan Clarey.',
  sache:
    "La plus longue noire du domaine selon le plan officiel : environ 10 km et 1 200 m de dénivelé jusqu'aux Brévières. Pas toujours damée. OSM ne nomme qu'une partie du tracé.",
  leisse: 'Naturide du glacier de la Grande Motte.',
  'johan clarey': 'Noire de Tovière vers Tignes Le Lac, anciennement « Trolles ».'
};
/** @type {Record<string, string>} */
export const NOTES_REMONTEES = {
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
export const REMONTEES_LIAISON = new Set(['toviere', 'fresse', 'tufs', 'tommeuses', 'borsat']);
/* Remontées qui ferment les premières avec le vent (js/logique/vent.js) : pour l'instant les liaisons seules.
 * À compléter d'après l'expérience (sommets : Grande Motte, Aiguille Percée, Leisse…), noms « clés » comme
 * ci-dessus. */
export const REMONTEES_EXPOSEES = new Set([...REMONTEES_LIAISON]);
/* État des remontées publié par l'automatisation « État des remontées » (.github/workflows/etat-remontees.yml)
 * sur la branche « etat » du dépôt : le téléphone ne contacte jamais la station, seulement GitHub. */
export const URL_ETAT_REMONTEES = 'https://raw.githubusercontent.com/tortachi/carte-ski/etat/remontees.json';
/* Bulletins d'avalanche de Météo-France (Licence Ouverte 2.0), rassemblés toutes les heures par le dépôt carte-rando
 * (.github/workflows/bulletins.yml) : le téléphone ne lit que ce fichier sur GitHub. */
export const URL_BULLETINS = 'https://raw.githubusercontent.com/tortachi/carte-rando/bulletins/bulletins.json';
/* Prix des restaurants d'altitude, pour un plat : 1 = moins de 20 €, 2 = 20 à 30 €, 3 = 30 à 45 €,
 * 4 = plus de 45 €. Clé : nom du restaurant en minuscules, sans accents (voir cle). À remplir seulement
 * avec une information vérifiée (carte du restaurant, ticket) : null = non renseigné, rien n'est affiché.
 * L'appli l'affiche comme indicatif. Niveaux déduits du prix médian des plats sur les cartes publiées par les
 * restaurants, lues le 28 décembre 2026 : voir docs/donnees.md. */
/** @type {Record<string, 1 | 2 | 3 | 4 | null>} */
export const PRIX_RESTOS = {
  edelweiss: 3,
  'le signal': 2, // brasserie ; le restaurant de l'étage est au niveau 3
  "l'alpage": null,
  'le panoramic': 4,
  'folie douce / la fruitiere': 3, // La Fruitière
  'le refuge de solaise': 3,
  'les marmottes': null,
  'le palet': null
};
/** Carte publiée par le restaurant (lien, jamais une copie : une carte est protégée). @type {Record<string, string>} */
export const CARTES_RESTOS = {
  edelweiss: 'https://edelweissgroupvaldisere.com/Edelweiss-menu',
  'le signal': 'https://lesignalvaldisere.com/menus/brasserie.pdf',
  'le panoramic': 'https://maison-bouvier.com/assets/cartes/carte-panoramic-hiver-26-27.pdf',
  'folie douce / la fruitiere': 'https://www.lafoliedouce.com/fr/restaurant-val-isere.html',
  'le refuge de solaise': 'https://www.lerefuge-valdisere.com/restaurants-bar'
};
export const TEXTE_PRIX = ['', '€ · moins de 20 € le plat', '€€ · 20 à 30 €', '€€€ · 30 à 45 €', '€€€€ · plus de 45 €'];
// Avis (Google Maps) : recherche par nom et station ; les villages de Tignes sont à l'ouest de x = 740
/** @type {(o: { n: string, x: number }) => string} */
export const lienAvis = o =>
  'https://www.google.com/maps/search/?api=1&query=' +
  encodeURIComponent(`${o.n} ${o.x < 740 ? 'Tignes' : "Val d'Isère"} restaurant`);
/** [identifiant, nom, type, longitude, latitude, note] @type {[string, string, string, number, number, string][]} */
export const POINTS_AJOUTES = [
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
  ['x17', 'Arrivée télésiège des Merles', 'photo', 6.87608, 45.45977, "Phototrap juste avant l'arrivée du télésiège."]
];
export const NOM_NIVEAU = ['', 'bleu', 'rouge', 'noir'];
// Rectangle de la carte (x, y, largeur, hauteur) que couvrent le fond et ses bords fondus : 10 unités de plus que l'image
const [FOND_X, FOND_Y] = projeter(CADRE_GEO[0], CADRE_GEO[3]),
  [FOND_X2, FOND_Y2] = projeter(CADRE_GEO[1], CADRE_GEO[2]);
export const CADRE_FOND = [FOND_X - 10, FOND_Y - 10, FOND_X2 - FOND_X + 20, FOND_Y2 - FOND_Y + 20];
