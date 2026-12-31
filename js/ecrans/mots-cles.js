// @ts-check
/*
 * Mots de la recherche (js/ecrans/chercher.js) : autres façons de nommer un genre de lieu, et pages de l'appli qu'on
 * peut chercher (« urgence » ouvre SOS, « sauvegarde » ouvre Mes données).
 */
// autres mots pour chercher les lieux, par genre
/** @type {Record<string, string>} */
export const SYNONYMES = {
  Pharmacie: 'santé médicament',
  'Centre médical': 'santé médecin docteur',
  'Cabinet médical': 'santé médecin docteur',
  Alimentation: 'supermarché supérette courses épicerie magasin',
  Boulangerie: 'pain viennoiserie pâtisserie',
  Parking: 'garage voiture stationnement garer',
  'Office de tourisme': 'information renseignement accueil',
  'Centre aquatique': 'piscine natation spa baignade',
  Patinoire: 'glace patin',
  Laverie: 'linge lavomatique machine',
  'Gare routière': 'bus car aéroport transfert',
  resto: 'restaurant resto manger repas',
  loc: 'location magasin loueur',
  park: 'snowpark freestyle',
  dab: 'banque argent retrait dab',
  dae: 'dae coeur',
  wc: 'wc',
  hs: 'pique-nique',
  sk: 'caisse',
  pied: 'balade promenade marche raquettes',
  remontee: 'remontée mécanique',
  piste: 'piste',
  v: 'débutant facile'
};
// pages qu'on peut chercher : [écran ou partie de Séjour, titre, contenu, autres mots]
export const PAGES = [
  [
    'vSos',
    'SOS et numéros d’urgence',
    '112, secours des pistes, ma position, bulletin avalanche',
    '112 114 15 urgent appeler aide secours accident blessé blessure pisteur police pompiers samu avalanche hors-piste'
  ],
  ['vToday', 'Météo du jour', 'Dans Aujourd’hui', 'temps prévisions température vent neige'],
  [
    'sInfos',
    'Navettes et train violet',
    'Horaires, dans Séjour › Infos pratiques',
    'bus car arrêt transport horaire gratuit'
  ],
  [
    'sInfos',
    'Webcams',
    'Sites de Val d’Isère et de Tignes, dans Séjour › Infos pratiques',
    'webcam caméra direct image vue brouillard visibilité ciel neige'
  ],
  [
    'sReg',
    'Réglages',
    'Maison, dates, rythme, heures de fermeture',
    'voix parler son audio paramètres options horaire fermeture gants batterie logement alerte'
  ],
  [
    'sJours',
    'Carnet des journées',
    'Dans Séjour',
    'descentes remontées temps détail revoir film rejouer traces gps statistiques défis souvenirs'
  ],
  [
    'sPense',
    'Pense-bête',
    'Fiche médicale, forfait, voiture, réservations, dépenses',
    'assurance allergie santé casier parking garée budget argent payer partage comptes remboursement restaurant réserver départ clés'
  ],
  ['sBk', 'Mes données', 'Sauvegarde, dans Séjour', 'sauvegarde exporter importer effacer'],
  ['sSim', 'Mode essai', 'Essayer l’appli avant le départ, dans Séjour', 'simulation test démonstration'],
  ['sNouv', 'Nouveautés', 'Dans Séjour', 'version']
];
