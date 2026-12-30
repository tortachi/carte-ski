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
import { minutesMaintenant } from '../base/temps.js';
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
import { noeudsDepart, noeudsProches } from '../logique/reseau.js';
import { durees, reseauAbsent, reseauOuNul } from '../trajet/calcul.js';
import { changerDepart, choisirLieuDepuis } from '../trajet/lieux.js';
import { arretsAPied, marcheVillage } from '../trajet/a-pied.js';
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
/** Durée (secondes) jusqu'à un point, remontées ouvertes. @type {(G: Reseau, from: { x: number, y: number }, src: number[], now: number) => (p: { x: number, y: number }) => number} */
function dureesOuvertes(G, from, src, now) {
  const tree = durees(G, src, now, REGLAGES.lvl);
  return p =>
    Math.min(
      ...noeudsProches(G, p.x, p.y).map(n => tree[n] + (Math.hypot(G.X[2 * n] - p.x, G.X[2 * n + 1] - p.y) * 10) / 1.2)
    );
}
/** Remontées fermées : à pied et en navette, d'arrêt en arrêt. @type {typeof dureesOuvertes} */
function dureesFermees(G, from, src, now) {
  const A = arretsAPied(G, from)[0],
    avant = A ? A.sec : 0,
    opt = optionsSoir(G, true, now),
    tree = durees(G, A ? [A.n] : src, now + avant / 60, REGLAGES.lvl, opt);
  return p => {
    const t = avant + Math.min(Infinity, ...arretsAPied(G, p).map(({ n, sec }) => tree[n] + sec));
    // tôt le matin : pas de trajet qui attend l'ouverture des remontées
    return now < OUVERTURE && now + t / 60 > OUVERTURE ? Infinity : t;
  };
}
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
  const src = noeudsDepart(G, from.x, from.y),
    ferme = remonteesFermees(),
    now = ferme ? minutesSoir() : minutesMaintenant(),
    duree = ferme ? dureesFermees(G, from, src, now) : dureesOuvertes(G, from, src, now);
  if (categorieProche !== cat0) return;
  const test = CATEGORIES_PROCHES.find(c => c[0] === categorieProche)[2];
  const L = POINTS.filter(test)
    .map(p => {
      const marche = marcheVillage(G, from, p),
        t = duree(/** @type {{ x: number, y: number }} */ (/** @type {any} */ (p))),
        // le calcul ne compte pas toujours la marche jusqu'au réseau : à peu près égal, on dit « à pied »
        pied = marche !== null && marche <= t + 300;
      return { p, t: pied ? marche : t, pied, d: Math.hypot(p.x - from.x, p.y - from.y) * 10 };
    })
    .filter(r => isFinite(r.t))
    .sort((a, b) => a.t - b.t)
    .slice(0, 5);
  const head = html`<p class="small">
    Depuis ${from.lab}${MA_POSITION ? '' : " (le GPS n'a pas encore trouvé votre position)"},
    ${ferme ? 'à pied ou en navette : remontées fermées à cette heure' : `à votre niveau, remontées ouvertes à ${heureTexte(now)}`}.
  </p>`;
  if (!L.length) {
    o.innerHTML = html`${head}${ferme ? brut('<div class="warn">Rien d’accessible à pied ou en navette à cette heure. Choisissez une autre catégorie.</div>') : brut("<div class=\"warn\">Rien d'accessible d'ici à votre niveau pour le moment. Augmentez le niveau dans Aujourd'hui › Aller à… › Options, ou choisissez une autre catégorie.</div>")}`;
    return;
  }
  o.innerHTML = html`${head}${L.map(
    ({ p, t, d, pied }) =>
      html`<div class="item">
        <button type="button" class="nm" data-act="show" data-id="${p.id}">
          <b>${p.n}</b
          ><small
            >${t < 90 ? 'Vous y êtes' : '≈ ' + dureeTexte(t) + (pied ? ' à pied' : '')} · ${distanceTexte(d)} à vol
            d'oiseau${p.vil ? ' · au village' : ''}</small
          ></button
        ><button class="btn ghost sm" ${pied ? 'data-act=show' : 'data-tact=neargo'} data-id="${p.id}">
          ${pied ? 'Voir' : 'Y aller'}
        </button>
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
