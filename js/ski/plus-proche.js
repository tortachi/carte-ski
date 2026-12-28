/*
 * « Le plus proche » : restaurant, toilettes, remontée… autour de soi.
 */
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
import { dijkstra, reseauAbsent, reseauOuNul } from '../trajet/calcul.js';
import { changerDepart, choisirLieuDepuis } from '../trajet/lieux.js';
import { calculerTrajet } from '../trajet/resultat.js';
import { montrerTrajet } from '../trajet/trace.js';
/*
 * Le plus proche, dernière descente idéale, planning des 7 jours, mode gants,
 * mise à jour forcée, puis démarrage de l'appli (chargement de data.json et demarrer()).
 */
/* ================= Le plus proche ================= */
const CATEGORIES_PROCHES = [
  ['wc', 'Toilettes', o => o.t === 'serv' && o.sv.includes('wc')],
  ['manger', 'Manger', o => o.t === 'resto'],
  ['hs', 'Salle hors-sac', o => o.t === 'serv' && o.sv.includes('hs')],
  ['sec', 'Poste de secours', o => o.t === 'serv' && o.sv.includes('sec')],
  ['sante', 'Pharmacie, médecin', o => o.t === 'sante'],
  ['loc', 'Location de skis', o => o.t === 'loc']
];
export let categorieProche = null;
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
    now = minutesMaintenant(),
    tree = dijkstra(G, src, [], now, REGLAGES.lvl, { full: true });
  if (categorieProche !== cat0) return;
  const test = CATEGORIES_PROCHES.find(c => c[0] === categorieProche)[2];
  const L = POINTS.filter(/** @type {any} */ (test))
    .map(p => {
      let best = Infinity;
      noeudsProches(G, p.x, p.y).forEach(n => {
        const d = tree[n] + (Math.hypot(G.X[2 * n] - p.x, G.X[2 * n + 1] - p.y) * 10) / 1.2;
        if (d < best) best = d;
      });
      return { p, t: best, d: Math.hypot(p.x - from.x, p.y - from.y) * 10 };
    })
    .filter(r => isFinite(r.t))
    .sort((a, b) => a.t - b.t)
    .slice(0, 5);
  const head = html`<p class="small">
    Depuis ${from.lab}${MA_POSITION ? '' : " (le GPS n'a pas encore trouvé votre position)"}, à votre niveau, remontées
    ouvertes à ${heureTexte(now)}.
  </p>`;
  if (!L.length) {
    o.innerHTML = html`${head}${brut("<div class=\"warn\">Rien d'accessible d'ici à votre niveau pour le moment. Augmentez le niveau dans Aujourd'hui › Aller à… › Options, ou choisissez une autre catégorie.</div>")}`;
    return;
  }
  o.innerHTML = html`${head}${L.map(
    ({ p, t, d }) =>
      html`<div class="item">
        <button type="button" class="nm" data-act="show" data-id="${p.id}">
          <b>${p.n}</b
          ><small
            >${t < 90 ? 'Vous y êtes' : '≈ ' + dureeTexte(t)} · ${distanceTexte(d)} à vol
            d'oiseau${p.vil ? ' · au village' : ''}</small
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
export function allerAuPlusProche(id) {
  const it = trouverElement(id);
  if (!it) return;
  if (MA_POSITION) $('#rFrom').value = 'gps:';
  choisirLieuDepuis('to', id);
  changerDepart(minutesMaintenant());
  afficherEcran('vToday');
  ouvrirItineraire();
  // pas de trajet (on y est déjà, GPS imprécis…) : le message reste à l'écran, pas l'ancien trajet sur la carte
  calculerTrajet().then(ok => ok && montrerTrajet());
}

// modifiées depuis d'autres fichiers (un import ne peut pas être réaffecté)
export const changerCategorieProche = v => (categorieProche = v);
quandEcran('vList', () => categorieProche && afficherPlusProches());
