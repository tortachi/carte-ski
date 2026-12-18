// @ts-check
/*
 * Corrections des tracés OpenStreetMap d'après le plan officiel des pistes (couleurs, naturides,
 * remontées masquées, services aux gares, jonctions manquantes). corrigerAvecPlan() les applique au démarrage.
 */
import { cle } from './outils.js';
/* ================= Plan officiel des pistes 2026-27 =================
   Corrections des tracés OpenStreetMap d'après le plan officiel Tignes – Val d'Isère, et éléments de sa légende. */
export const PLAN_COULEUR = { 'combe folle': 'n', cugnai: 'r', 'pays desert': 'b', rabotch: 'r' };
export const PLAN_NATURIDE = new Set([
  '3000',
  'aiguille percee',
  'campanules',
  'envers de campanules',
  'foret',
  'golf',
  'guerlain chicherit',
  'leisse',
  'marmottons',
  'paquerettes',
  'piste s',
  'silene',
  'tunnel'
]);
export const PLAN_CACHEES = new Set(['rosolin i', 'rosolin ii', 'termignon 1', 'termignon 2', 'champagny']);
// Télésièges à pinces fixes (lents), comptés à tort à 5 m/s comme des débrayables dans data.json : leurs temps de
// montée étaient deux fois trop courts, et les heures limites de retour trop tardives.
export const PLAN_PINCES_FIXES = new Set(['aiguille percee', 'datcha', 'grand huit', 'grand pre']);
const VITESSE_PINCES_FIXES = 2.3; // m/s, comme les autres télésièges fixes de data.json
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
export const NOM_SECTEUR = { val: "Val d'Isère", tig: 'Tignes' };
/* Accès des piétons et du ski de fond aux remontées, hiver 2026-27. Clé : nom de la remontée (cle) ; valeur :
   [ski de fond permis, piéton permis, précision, piétons en montée seulement]. « Accès libre » : sans forfait.
   - Tignes : tableau « Conditions d'accès aux appareils » (DQ04 16),
     public.tignes.net/TIGNES.NET/RM/ACCES_RM_TIGNES_HIVER.pdf. Absents de data.json : téléskis 3500 I & II,
     tapis de Balme, ascenseur des Brévières.
   - Val d'Isère : pas de tableau ; la page « Balades à pied » de valdisere.com cite les remontées ouvertes aux
     piétons (forfait piéton) et, pour le ski de fond, la télécabine de Solaise (lac de l'Ouillette). Les
     autres remontées de Val d'Isère sont tenues pour interdites aux piétons et au ski de fond. */
export const ACCES_REMONTEES = {
  'perce-neige': [1, 1, 'déconseillé aux moins de 2 ans'],
  'grande motte': [0, 1, 'interdit aux moins de 2 ans'],
  toviere: [0, 1],
  'tcd8 des brevieres': [1, 1, 'accès libre'],
  'tcd10 des boisses': [1, 1],
  lanches: [0, 0],
  vanoise: [1, 0],
  'tsd6 bollin': [0, 1, 'accès libre'],
  fresse: [0, 0],
  paquis: [0, 0],
  'tsd6 chaudannes': [1, 1],
  tommeuses: [0, 0],
  merles: [0, 0],
  'tsd6 grattalu': [0, 0],
  'tsd6 tichot': [0, 1],
  palafour: [0, 0],
  'aiguille percee': [0, 0],
  'tsd6 aiguille rouge': [1, 1],
  'tsd6 marais': [0, 0],
  tufs: [0, 0],
  rosset: [1, 0],
  panoramic: [1, 0],
  'tsf3 col des ves': [0, 0],
  'grand huit': [0, 0],
  almes: [0, 0],
  'tkd1 chardonnet': [0, 0],
  'combe folle': [0, 0],
  'tkd1 col du palet': [0, 0],
  'tke grande parei': [0, 0],
  lavachet: [0, 0],
  centre: [1, 1, 'accès libre'],
  'tapis 1 tignes 1800': [1, 1, 'accès libre'],
  'tapis 2 tignes 1800': [1, 1, 'accès libre'],
  'val claret': [0, 1, 'accès libre'],
  replat: [0, 0],
  solaise: [1, 1, 'forfait piéton'],
  olympique: [0, 1, 'forfait piéton'],
  funival: [0, 1, 'forfait piéton'],
  daille: [0, 1, 'forfait piéton'],
  fornet: [0, 1, 'forfait piéton'],
  "vallon de l'iseran": [0, 1, 'forfait piéton'],
  cascade: [0, 1, 'forfait piéton ; redescente non précisée par Val d’Isère'],
  cema: [0, 1, 'forfait piéton, en montée seulement', 1]
};
/* Sentiers piétons d'hiver entre deux gares, absents des tracés OSM : [remontée, bout ('top'/'bot'),
   remontée, bout]. Parcourus dans ce sens seulement, et jamais à skis. Source : page « Balades à pied » de
   valdisere.com (du haut du Vallon au pied du glacier du Pisaillas, retour par le télésiège Céma). */
export const SENTIERS_PIETONS = [
  ["vallon de l'iseran", 'top', 'cascade', 'bot'],
  ['cema', 'top', "vallon de l'iseran", 'top']
];
/** Façons de se déplacer : seul le ski emprunte les pistes ; les autres ne prennent que les remontées permises. */
export const MODES = { ski: 'Ski', fond: 'Ski de fond', pieton: 'Piéton' };
// corrige pistes, remontées et points (data.json) d'après le plan officiel ; appelé par remplirEtat (js/etat.js)
export function corrigerAvecPlan(PI, LI, PO) {
  PI.forEach(p => {
    const k = cle(p.n || '');
    if (PLAN_COULEUR[k]) p.c = PLAN_COULEUR[k];
    else if (k === 'signal' && p.c === 'n') p.c = 'b';
    if (PLAN_NATURIDE.has(k)) {
      p.c = 'f';
      p.nat = 1;
    }
  });
  LI.forEach(l => {
    const k = cle(l.n);
    if (PLAN_CACHEES.has(k)) l.hide = 1;
    if (l.t === 'Télésiège' && PLAN_PINCES_FIXES.has(k)) l.v = VITESSE_PINCES_FIXES;
    if (PLAN_DIFFICILES.has(k)) l.hard = 1;
    const a = ACCES_REMONTEES[k];
    if (a) l.acc = { fond: !!a[0], pieton: !!a[1], note: a[2] || '', montee: !!a[3] };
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
