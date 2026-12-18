// Lecture du bulletin Lumiplan d'une station (page HTML publique) : remontées, état et heures du jour.
// Utilisé par tools/etat/assembler.mjs, dans l'automatisation « État des remontées », jamais sur un téléphone.
//
// La page n'est pas une interface prévue pour les programmes : on n'en lit que des morceaux précis, et tout
// ce qui ne ressemble pas exactement à l'attendu est ignoré. Aucun texte de la page n'est exécuté ni recopié
// tel quel dans le fichier publié (seuls des noms, comparés à la table de correspondance, et des heures HH:MM).
//
// Une remontée, dans la page :
//   <div class="POI_info"> … type/GONDOLA.svg" class="img_type" … <span class="nom">TC DE TOVIERE</span>
//   <div class="heure"><span>09:00</span> <span> - </span> <span>16:30 </span></div> …
//   etats/lp_runway_trail_scheduled.svg" class="img_status" alt="statut ouverture"> … </div>

export const URL_LUMIPLAN = station =>
  `https://bulletinv3.lumiplan.pro/bulletin.php?station=${encodeURIComponent(station)}&region=alpes&pays=france&lang=fr`;

// types de pictogramme qui désignent une remontée (les autres sont des pistes, zones ludiques…)
const TYPES_REMONTEES = new Set([
  'CHAIRLIFT',
  'DETACHABLE_CHAIRLIFT',
  'FUNICULAR',
  'GONDOLA',
  'MAGIC_CARPET',
  'ROPE_TOW',
  'SURFACE_LIFT',
  'TRAM',
  'CABLE_CAR'
]);
// pictogramme d'état → code publié (js/logique/ouvertures.js)
const ETATS = {
  opened: 'o',
  closed: 'f',
  scheduled: 'p',
  delayed: 'r',
  on_hold: 's',
  out_period: 'x'
};
const HEURE = /^([01]\d|2[0-3]):[0-5]\d$/;
// entités HTML courantes dans les noms (« TC Tovi&egrave;re »)
const ENTITES = { amp: '&', apos: "'", quot: '"', lt: '<', gt: '>', nbsp: ' ', egrave: 'è', eacute: 'é' };
const texte = s =>
  s
    .replace(/&(#\d+|[a-z]+);/g, (m, e) =>
      e[0] === '#' ? (+e.slice(1) <= 0x10ffff ? String.fromCodePoint(+e.slice(1)) : '') : (ENTITES[e] ?? m)
    )
    .replace(/[\u0000-\u001f]/g, '')
    .trim();

/**
 * @param {string} html page du bulletin
 * @returns {{ nom: string, type: string, e: string, h?: string, fin?: string }[]} remontées lues
 */
export function lireBulletin(html) {
  if (typeof html !== 'string') return [];
  const out = [];
  for (const bloc of html.split('class="POI_info"').slice(1)) {
    const type = /type\/([A-Z_]{2,40})\.svg"\s+class="img_type"/.exec(bloc);
    if (!type || !TYPES_REMONTEES.has(type[1])) continue;
    const nom = /class="nom">([^<]{1,80})</.exec(bloc);
    const etat = /etats\/lp_runway_trail_([a-z_]{2,20})\.svg/.exec(bloc);
    if (!nom || !etat || !(etat[1] in ETATS)) continue;
    const heures = /class="heure">([\s\S]{0,300}?)<\/div>/.exec(bloc);
    const hs = heures ? [...heures[1].matchAll(/<span>\s*([0-9:]{4,5})\s*<\/span>/g)].map(m => m[1]) : [];
    const r = { nom: texte(nom[1]), type: type[1], e: ETATS[etat[1]] };
    if (HEURE.test(hs[0] || '')) r.h = hs[0];
    if (HEURE.test(hs[1] || '')) r.fin = hs[1];
    if (r.nom) out.push(r);
  }
  return out;
}
