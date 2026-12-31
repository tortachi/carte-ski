// @ts-check
/*
 * « Le plus proche » : restaurant, toilettes, remontée… autour de soi.
 */
import { OUVERTURE } from '../base/constantes.js';
import {
  $,
  brut,
  calqueCarte,
  carteSvg,
  distanceTexte,
  dureeTexte,
  heureTexte,
  html,
  squelette
} from '../base/outils.js';
import { dateStation, minutesMaintenant } from '../base/temps.js';
import { ouvrirItineraire } from '../ecrans/itineraire.js';
import { afficherEcran, quandEcran } from '../ecrans/navigation.js';
import {
  CARTE_HAUTEUR,
  CARTE_LARGEUR,
  CARTE_X,
  CARTE_Y,
  MA_POSITION,
  POINTS,
  REGLAGES,
  trouverElement
} from '../etat.js';
import { autourDeMidi, pleinMidi } from '../logique/affluence.js';
import { etatHoraires } from '../logique/horaires.js';
import { marcheVillage, mieuxAPied, noeudsAPied } from '../logique/marche.js';
import { auVillage, durees, niveauRetour, reseauAbsent, reseauOuNul } from '../trajet/calcul.js';
import { encoreEnHautHTML } from '../trajet/encore-en-haut.js';
import { changerDepart, choisirLieuDepuis } from '../trajet/lieux.js';
import { minutesSoir, optionsSoir, remonteesFermees } from '../trajet/horaires.js';
import { calculerTrajetMaintenant } from '../trajet/resultat.js';
import { montrerTrajet } from '../trajet/trace.js';
/* ================= Le plus proche ================= */
/** @type {[string, string, (o: import('../etat.js').Element) => boolean][]} */
const CATEGORIES_PROCHES = [
  ['wc', 'Toilettes', o => o.t === 'serv' && o.sv.includes('wc')],
  ['manger', 'Manger', o => o.t === 'resto'],
  ['hs', 'Salle hors-sac', o => o.t === 'serv' && o.sv.includes('hs')],
  ['sec', 'Poste de secours', o => o.t === 'serv' && o.sv.includes('sec')],
  ['sante', 'Pharmacie, médecin', o => o.t === 'sante'],
  ['loc', 'Location de skis', o => o.t === 'loc']
];
/** @type {string | null} */
export let categorieProche = null;
/** @typedef {import('../logique/reseau.js').Reseau} Reseau */
/** Durée (secondes) depuis src jusqu'à un lieu, et si l'on y va tout à pied. @type {(G: Reseau, src: import('../logique/marche.js').Noeuds, now: number, ferme: boolean) => (p: any) => { t: number, pied: boolean }} */
function dureesVers(G, src, now, ferme) {
  const tree = durees(G, src, now, REGLAGES.lvl, ferme ? optionsSoir(G, true, now) : undefined);
  return p => {
    const village = auVillage(p),
      dst = noeudsAPied(G, p, { village }),
      t = dst.reduce((m, n) => Math.min(m, tree[n] + (dst.marche?.get(n) ?? 0)), Infinity),
      pied = (village || ferme) && src.point ? marcheVillage(G, src.point, p) : null;
    if (pied !== null && mieuxAPied(pied, t)) return { t: pied, pied: true };
    // tôt le matin : pas de trajet qui attend l'ouverture des remontées
    return { t: now < OUVERTURE && now + t / 60 > OUVERTURE ? Infinity : t, pied: false };
  };
}
/** Ouvert à l'heure où l'on arrivera ; null : horaires inconnus. @type {(o: import('../etat.js').Element, t: number) => { ouvert: boolean, ferme?: string } | null} */
const aLArrivee = (o, t) => (o.op ? etatHoraires(o.op, new Date(dateStation().getTime() + t * 1000)) : null);
/** @type {(G: Reseau, p: any, t: number) => string} */
function detailResto(G, p, t) {
  const e = aLArrivee(p, t),
    niveau = p.vil ? 1 : Math.min(...noeudsAPied(G, p, {}).map(n => niveauRetour(G, n)), 4);
  return [
    e ? (e.ouvert ? `ouvert à votre arrivée, jusqu’à ${e.ferme}` : 'fermé à votre arrivée') : 'horaires non renseignés',
    niveau > REGLAGES.lvl && 'retour au-dessus de votre niveau'
  ]
    .filter(Boolean)
    .join(' · ');
}
/** @type {(arrivee: number) => any} */
const conseilMidi = arrivee =>
  !autourDeMidi(arrivee)
    ? ''
    : pleinMidi(arrivee)
      ? html`<div class="ouvt">
          Vous arriveriez en pleine heure de pointe (midi à 13 h 45, en général). Plus calme vers 14 h : les pistes,
          elles, se vident pendant ce temps.
        </div>`
      : html`<div class="ouvt">
          ${arrivee < 720 ? 'Bonne heure pour manger : avant la foule de midi.' : 'Bonne heure pour manger : la foule est passée. Vérifiez que la cuisine sert encore.'}
        </div>`;
export async function afficherPlusProches() {
  const o = $('#nearOut');
  document
    .querySelectorAll('#nearTabs button')
    .forEach(b => b.setAttribute('aria-pressed', String(/** @type {any} */ (b).dataset.c === categorieProche)));
  if (!categorieProche) {
    o.innerHTML = '';
    return;
  }
  o.innerHTML = squelette('Recherche…', 4);
  const cat0 = categorieProche;
  const G = await reseauOuNul();
  if (!G) {
    reseauAbsent(o, afficherPlusProches);
    return;
  }
  const from = MA_POSITION
    ? { x: MA_POSITION.x, y: MA_POSITION.y, lab: 'votre position' }
    : (() => {
        const c = centreDeLaVue();
        return { x: c[0], y: c[1], lab: 'le centre de la carte' };
      })();
  const src = noeudsAPied(G, from, { depart: true }),
    ferme = remonteesFermees(),
    now = ferme ? minutesSoir() : minutesMaintenant(),
    duree = dureesVers(G, src, now, ferme);
  if (categorieProche !== cat0) return;
  const test = CATEGORIES_PROCHES.find(c => c[0] === categorieProche)[2];
  const manger = categorieProche === 'manger',
    fermeA = (/** @type {{ p: any, t: number }} */ r) => Number(manger && aLArrivee(r.p, r.t)?.ouvert === false);
  const L = POINTS.filter(test)
    .map(p => {
      return { p, ...duree(p), d: Math.hypot(p.x - from.x, p.y - from.y) * 10 };
    })
    .filter(r => isFinite(r.t))
    // un restaurant fermé quand on y arrivera passe après les autres
    .sort((a, b) => fermeA(a) - fermeA(b) || a.t - b.t)
    .slice(0, 5);
  const head = html`<p class="small">
    Depuis ${from.lab}${MA_POSITION ? '' : " (le GPS n'a pas encore trouvé votre position)"},
    ${ferme ? 'à pied ou en navette : remontées fermées à cette heure' : `à votre niveau, remontées ouvertes à ${heureTexte(now)}`}.
  </p>`;
  if (!L.length) {
    o.innerHTML = html`${head}${ferme && MA_POSITION ? encoreEnHautHTML(G) : ''}${ferme ? brut('<div class="warn">Rien d’accessible à pied ou en navette à cette heure. Choisissez une autre catégorie.</div>') : brut("<div class=\"warn\">Rien d'accessible d'ici à votre niveau pour le moment. Augmentez le niveau dans Aujourd'hui › Aller à… › Options, ou choisissez une autre catégorie.</div>")}`;
    return;
  }
  o.innerHTML = html`${head}${manger ? conseilMidi(now + L[0].t / 60) : ''}${L.map(
    ({ p, t, d, pied }) =>
      html`<div class="item">
        <button type="button" class="nm" data-act="show" data-id="${p.id}">
          <b>${p.n}</b
          ><small
            >${t < 90 ? 'Vous y êtes' : '≈ ' + dureeTexte(t) + (pied ? ' à pied' : '')} · ${distanceTexte(d)} à vol
            d'oiseau${p.vil ? ' · au village' : ''}${manger ? html`<br />${detailResto(G, p, t)}` : ''}</small
          ></button
        ><button class="btn ghost sm" data-tact="neargo" data-id="${p.id}">Y aller</button>
      </div>`
  )}`;
}
function centreDeLaVue() {
  try {
    const vb = carteSvg.viewBox.baseVal;
    const p = carteSvg.createSVGPoint();
    p.x = vb.x + vb.width / 2;
    p.y = vb.y + vb.height / 2;
    const m = calqueCarte.getCTM().inverse();
    const q = p.matrixTransform(m);
    return [q.x, q.y];
  } catch (e) {
    return [CARTE_X + CARTE_LARGEUR / 2, CARTE_Y + CARTE_HAUTEUR / 2];
  }
}
/** @param {string} id */
export function allerAuPlusProche(id) {
  const it = trouverElement(id);
  if (!it) return;
  if (MA_POSITION) $('#rFrom').value = 'gps:';
  choisirLieuDepuis('to', id);
  changerDepart(minutesMaintenant());
  afficherEcran('vToday');
  ouvrirItineraire();
  // pas de trajet (on y est déjà, GPS imprécis…) : le message reste à l'écran, pas l'ancien trajet sur la carte
  calculerTrajetMaintenant().then(ok => ok && montrerTrajet());
}

// modifiées depuis d'autres fichiers (un import ne peut pas être réaffecté)
/** @param {string | null} v */
export const changerCategorieProche = v => (categorieProche = v);
quandEcran('vList', () => categorieProche && afficherPlusProches());
