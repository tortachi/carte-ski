// @ts-check
/*
 * Corrections des tracés OpenStreetMap d'après le plan officiel des pistes (couleurs, naturides,
 * remontées masquées, services aux gares, jonctions manquantes). corrigerAvecPlan() les applique au démarrage.
 */
import { cle } from './outils.js';
import { SAISON } from './saison.js';
/* ================= Plan officiel des pistes 2026-27 =================
   Corrections des tracés OpenStreetMap d'après le plan officiel Tignes – Val d'Isère, et éléments de sa légende. */
// Noms d'OSM remplacés par celui du plan (clé : nom d'OSM en minuscules sans accents)
export const PLAN_NOMS = { 'route des ruines': 'Myrtilles', 'retour lavachet': 'Dépôt' };
// Tronçons sans nom dans OSM, nommés d'après le plan officiel 2026-27 et le bulletin d'ouverture (clé : leur
// identifiant dans data.json, qui garde la forme « u:… »). Les Chartreux n'a pas de tracé à part dans OSM.
export const PLAN_NOMS_TRONCONS = {
  'u:137': 'Balmes', // du haut du Tichot au bas du Col du Palet, puis jusqu'à Carline
  'u:6': 'Balmes',
  'u:252': 'Balmes',
  'u:158': 'Balmes',
  'u:226': 'Bergerie', // le long du Replat, de Perce-Neige à Lys
  'u:295': 'Bergerie',
  'u:195': 'Buis', // le long des tapis de Tignes 1800
  'u:219': 'Lac Ouillette', // zone débutants autour des tapis du haut de Solaise
  'u:220': 'Lac Ouillette',
  'u:221': 'Lac Ouillette',
  'u:259': 'Lac Ouillette',
  'u:260': 'Lac Ouillette'
};
// Nombre de places des remontées où OSM ne le donne pas (remontees-mecaniques.net)
export const PLAN_PLACES = {
  glacier: '6',
  'grand pre': '4',
  rogoney: '4',
  village: '4',
  borsat: '4',
  rosset: '4',
  montet: '2',
  funival: '272'
};
export const PLAN_COULEUR = {
  'combe folle': 'n',
  cugnai: 'r',
  'liaison myrtilles pitots': 'v',
  myrtilles: 'v',
  'pays desert': 'b',
  pitots: 'v',
  rabotch: 'r',
  'traversee du rogoney': 'b'
};
export const PLAN_NATURIDE = new Set([
  '3000',
  'aiguille percee',
  'asters',
  'campanules',
  'envers de campanules',
  'epilobes',
  'foret',
  'golf',
  'guerlain chicherit',
  'marmottons',
  'œillet',
  'paquerettes',
  'piste s',
  'silene',
  'tunnel'
]);
export const PLAN_CACHEES = new Set(['rosolin i', 'rosolin ii', 'termignon 1', 'termignon 2', 'champagny']);
export const PLAN_DIFFICILES = new Set(['signal 1', 'signal 2', '3000', 'tkd1 chardonnet']);
export const PLAN_DEBUTANTS = {
  val: ['fornet', 'solaise', 'olympique', 'funival'],
  tig: ['toviere', 'tcd10 des boisses']
};
export const PLAN_DERNIERES = { val: ['toviere', 'fresse', 'tufs'], tig: ['borsat', 'tommeuses'] };
export const NOM_SERVICE = {
  wc: 'Toilettes',
  hs: 'Salle hors-sac',
  sec: 'Poste de secours',
  info: 'Point info - météo',
  vue: 'Vue panoramique',
  photo: 'Spot photo',
  det: 'Zone détente',
  dva: 'Point de contrôle DVA',
  sk: 'Vente de forfaits'
};
export const SERVICES = [
  ['cascade', 'b', 'wc'],
  ['cascade', 't', 'sec info'],
  ['montet', 't', 'photo vue'],
  ['cema', 't', 'info wc vue hs photo'],
  ['signal 1', 't', 'photo'],
  ['signal 1', 'b', 'dva'],
  ['3000', 't', 'photo'],
  ['fornet', 't', 'vue info sec wc det'],
  ['fornet', 'b', 'wc info sk'],
  ['cugnai', 't', 'dva'],
  ['madeleine express', 't', 'vue det'],
  ['glacier', 't', 'photo'],
  ['solaise', 't', 'wc info sec hs vue photo'],
  ['olympique', 'b', 'sec wc sk'],
  ['olympique', 't', 'wc info sec det vue photo'],
  ['grand pre', 't', 'dva vue photo'],
  ['daille', 'b', 'wc hs info sk'],
  ['daille', 't', 'wc photo'],
  ['slalom', 'b', 'sec info'],
  ['fresse', 't', 'det vue'],
  ['toviere', 't', 'vue dva sec info photo det'],
  ['toviere', 'b', 'wc sk info'],
  ['grande motte', 't', 'vue'],
  ['perce-neige', 't', 'info dva wc sec'],
  ['tkd1 col du palet', 't', 'vue'],
  ['tsd6 grattalu', 't', 'info sec dva vue'],
  ['aiguille percee', 't', 'sec info dva vue'],
  ['tsd6 aiguille rouge', 't', 'det vue photo'],
  ['tsd6 bollin', 'b', 'sk wc'],
  ['lavachet', 'b', 'sec'],
  ['tcd8 des brevieres', 'b', 'hs wc sk info'],
  ['tcd10 des boisses', 'b', 'sk info']
];
// [piste, couleur, bout de la piste (haut/bas), cible : piste voisine ou gare (sommet ou départ d'une remontée)]
export const PLAN_JONCTIONS = [
  ['violettes', 'b', 'top', ['p', 'creux', 'b']],
  ['arollay', 'b', 'top', ['l', 'laisinant', 'top']],
  ['bruyeres', 'b', 'top', ['l', 'aiguille percee', 'top']],
  ['genepy', 'b', 'top', ['l', 'perce-neige', 'top']],
  ['pyramides', 'b', 'bot', ['l', 'fornet', 'top']],
  ['vallon', 'b', 'bot', ['l', 'fornet', 'top']],
  ['lac/parc a moutons', 'b', 'bot', ['l', 'solaise', 'top']]
];
// Durée réelle du trajet de chaque remontée, en secondes (fiches de remontees-mecaniques.net, relevées le
// 17/12/2026) : corrigerAvecPlan en tire la vitesse l.v, pour que trajets et heures limites tombent juste. Une
// remontée absente garde la vitesse moyenne de son type, déjà dans data.json.
export const DUREES_REMONTEES = {
  // Tignes
  'perce-neige': 291,
  'tcd10 des boisses': 221,
  'tcd8 des brevieres': 150,
  'combe folle': 328,
  'tkd1 chardonnet': 230,
  'tkd1 col du palet': 361,
  'tke grande parei': 65,
  lavachet: 107,
  'grande motte': 170,
  vanoise: 264,
  lanches: 510,
  'aiguille percee': 175,
  'tsd6 bollin': 124,
  fresse: 377,
  'tsd6 aiguille rouge': 210,
  palafour: 264,
  'tsd6 chaudannes': 238,
  merles: 262,
  tufs: 305,
  'tsd6 grattalu': 264,
  'tsd6 marais': 393,
  paquis: 322,
  'tsd6 tichot': 241,
  panoramic: 177,
  almes: 273,
  'grand huit': 371,
  rosset: 204,
  // Val d'Isère
  olympique: 286,
  solaise: 390,
  "vallon de l'iseran": 386,
  3000: 197,
  'pays desert': 138,
  'signal 1': 180,
  'signal 2': 180,
  legettaz: 122,
  slalom: 143,
  'snow park': 143,
  montet: 274,
  lanche: 108,
  fornet: 103,
  'bellevarde express': 262,
  borsat: 415,
  cascade: 329,
  datcha: 173,
  'loyes express': 341,
  'manchet express': 389,
  'ts fontaine': 216,
  leissieres: 215,
  glacier: 356,
  laisinant: 371,
  'marmottes express': 221,
  'mont blanc': 443,
  cema: 235,
  cugnai: 348,
  'grand pre': 377,
  village: 185
};
export const NOM_SECTEUR = { val: "Val d'Isère", tig: 'Tignes' };
// corrige pistes, remontées et points (data.json) d'après le plan officiel ; appelé par remplirEtat (js/etat.js)
export function corrigerAvecPlan(PI, LI, PO) {
  PI.forEach(p => {
    if (!p.n && PLAN_NOMS_TRONCONS[p.id]) p.n = PLAN_NOMS_TRONCONS[p.id];
    if (PLAN_NOMS[cle(p.n || '')]) p.n = PLAN_NOMS[cle(p.n)];
    const k = cle(p.n || '');
    if (PLAN_COULEUR[k]) p.c = PLAN_COULEUR[k];
    if (PLAN_NATURIDE.has(k)) {
      p.c = 'f';
      p.nat = 1;
    }
  });
  LI.forEach(l => {
    const k = cle(l.n);
    if (PLAN_CACHEES.has(k)) l.hide = 1;
    if (PLAN_DIFFICILES.has(k)) l.hard = 1;
    if (DUREES_REMONTEES[k]) l.v = l.L / DUREES_REMONTEES[k];
    if (!l.o && PLAN_PLACES[k]) l.o = PLAN_PLACES[k];
    if (SAISON.pietons?.remontees[k]) l.pieton = SAISON.pietons.remontees[k]; // forfait piéton (saison.js)
    for (const sd of ['val', 'tig']) {
      if (PLAN_DEBUTANTS[sd].includes(k)) l.beg = sd;
      if (PLAN_DERNIERES[sd].includes(k)) l.last = sd;
    }
  });
  SERVICES.forEach(([n, e, codes], i) => {
    const l = LI.find(q => cle(q.n) === n);
    if (!l) return;
    const s = l.s,
      m = s.length,
      sv = codes.split(' ');
    const x = e === 'b' ? s[0] : s[m - 2],
      y = e === 'b' ? s[1] : s[m - 1];
    PO.push({
      id: 'sv' + i,
      t: 'serv',
      n: l.n + (e === 't' ? ' (sommet)' : ' (départ)'),
      x: +x + (e === 't' ? 4 : -4),
      y: +y,
      sv,
      cur: 1
    });
    (l.sv = l.sv || {})[e] = sv;
  });
}
/**
 * Villages où l'on peut habiter : [identifiant, nom, remontées dont le bas est dans le village].
 * @type {[string, string, string[]][]}
 */
export const VILLAGES = [
  ['valdaille', "Val d'Isère ou La Daille", ['Olympique', 'Solaise', 'Daille', 'Funival']],
  ['val', "Val d'Isère (village)", ['Olympique', 'Solaise']],
  ['aqua', "Val d'Isère · Centre Aquasportif", ['Olympique', 'Solaise', 'Bellevarde Express']],
  ['daille', 'La Daille', ['Daille', 'Funival']],
  ['fornet', 'Le Fornet', ['Fornet']],
  ['lac', 'Tignes Le Lac', ['Tovière', 'Palafour']],
  ['lavachet', 'Le Lavachet', ['TSD6 Chaudannes']],
  ['claret', 'Val Claret', ['Tufs', 'Perce-Neige', 'Fresse']],
  ['1800', 'Tignes 1800', ['TCD10 des Boisses']],
  ['brev', 'Les Brévières', ['TCD8 des Brévières']]
];
export const IDEES = [
  {
    id: 'i1',
    n: 'Le grand tour Val ↔ Tignes',
    lvl: 'r',
    d: "Des rouges des deux côtés : Bellevarde et La Daille côté Val d'Isère, Grande Motte et Palafour côté Tignes.",
    p: [
      ['Coupe du Monde', 'r'],
      ['Santons haut', 'r'],
      ['Double M', 'r'],
      ['Merles', 'r']
    ]
  },
  {
    id: 'i2',
    n: "Les noires de Val d'Isère",
    lvl: 'n',
    d: 'Les noires de Bellevarde, de Solaise et du Fornet.',
    p: [
      ['Face de Bellevarde', 'n'],
      ['Épaule du Charvet', 'n'],
      ['Piste S', 'n'],
      ['Rhône-Alpes', 'n'],
      ['Forêt', 'n']
    ]
  },
  {
    id: 'i3',
    n: 'Glacier de la Grande Motte',
    lvl: 'r',
    d: "Le haut du domaine, jusqu'à 3 456 m, puis la Double M jusqu'à Val Claret. Déjeuner possible au Panoramic (3 032 m).",
    p: [
      ['Glacier', 'r'],
      ['Rimaye', 'r'],
      ['Dahu', 'r'],
      ['Double M', 'r']
    ]
  },
  {
    id: 'i4',
    n: "La Sache jusqu'aux Brévières",
    lvl: 'n',
    d: 'La plus longue noire du domaine selon le plan officiel, et la Johan Clarey au-dessus de Tignes Le Lac.',
    p: [
      ['Sache', 'n'],
      ['Johan Clarey', 'n']
    ]
  },
  {
    id: 'i5',
    n: 'Iseran, Pissaillas & Fornet',
    lvl: 'r',
    d: "Le secteur du col de l'Iseran et du glacier du Pissaillas, puis la Forêt (noire) jusqu'au Fornet.",
    p: [
      ['Moraine', 'r'],
      ['Combe du Géant', 'r'],
      ['Pont Abatte', 'b'],
      ['Mangard', 'r'],
      ['Forêt', 'n']
    ]
  }
];
