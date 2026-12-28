// @ts-check
/*
 * Dernière descente idéale avant de rentrer.
 */
import { $, brut, distanceTexte, enMinutes, heureTexte, html } from '../base/outils.js';
import { minutesMaintenant } from '../base/temps.js';
import { afficherEcran } from '../ecrans/navigation.js';
import { MA_POSITION, REGLAGES, REMONTEES } from '../etat.js';
import { positionFiable } from '../logique/gps.js';
import { noeudsDepart } from '../logique/reseau.js';
import { dijkstra, durees, noeudsDuLieu, reseauAbsent, reseauOuNul } from '../trajet/calcul.js';
import { resumerTrajet } from '../trajet/etapes.js';
import { afficherTrajet, coordonneesTrajet } from '../trajet/trace.js';
/** @typedef {import('../logique/reseau.js').Reseau} Reseau */
/** @typedef {import('../logique/itineraire.js').Trajet} Trajet */
/** @typedef {import('../trajet/etapes.js').Resume} Resume */
/** Descente jusqu'à la maison : trajet et totaux. @typedef {{ R: Trajet, S: Resume }} Descente */
/**
 * @typedef {object} DerniereDescente
 * @property {number} sc note (plus elle est haute, plus la descente est belle)
 * @property {number} i remontée à prendre (indice dans REMONTEES)
 * @property {number} top son nœud du haut
 * @property {Descente} D descente depuis ce sommet
 * @property {number} arrTop arrivée au sommet, en minutes
 * @property {number} latest départ d'ici au plus tard, en minutes
 * @property {Reseau} G
 * @property {Trajet} R1 trajet jusqu'au sommet
 * @property {Resume} S1
 */
/* ================= Dernière descente idéale ================= */
// Montée par une remontée encore ouverte, puis la plus longue descente À SKIS jusqu'à la maison (sans remontée ni navette).
/**
 * @param {Reseau} G
 * @param {number} top nœud du haut de la remontée
 * @returns {Descente | null}
 */
export function retourSkis(G, top) {
  G.sh = G.sh || {};
  // le rythme change la durée de la descente : il fait partie de la clé (sinon durée de l'ancien rythme)
  const kk = top + '|' + REGLAGES.lvl + '|' + REGLAGES.home + '|' + REGLAGES.pace + '|' + REGLAGES.mode;
  if (kk in G.sh) return G.sh[kk];
  const R = dijkstra(G, [top], noeudsDuLieu(G, 'home:'), 1110, REGLAGES.lvl);
  let ok =
    !!R &&
    R.path.every(j => {
      const t = G.ty[j];
      return t !== 1 && t !== 3 && t !== 4 && t !== 6;
    });
  return (G.sh[kk] = ok ? { R, S: resumerTrajet(G, R) } : null);
}
/** Meilleure descente, 'maison' si l'on y est déjà, null s'il n'y en a plus. @returns {Promise<DerniereDescente | 'maison' | null>} */
async function meilleureDerniereDescente() {
  const G = await reseauOuNul();
  if (!G || !positionFiable(MA_POSITION)) return null;
  const now = minutesMaintenant(),
    src = noeudsDepart(G, MA_POSITION.x, MA_POSITION.y),
    home = noeudsDuLieu(G, 'home:');
  if (src.some(s => home.includes(s))) return 'maison';
  const tree = durees(G, src, now, REGLAGES.lvl);
  /** @type {{ sc: number, i: number, top: number, D: Descente, arrTop: number } | null} */
  let best = null;
  for (const [i, l] of REMONTEES.entries()) {
    if (l.hide || l.t === 'Tapis' || l.t === 'Fil neige' || !G.lift[i]) continue;
    const top = G.lift[i][1];
    if (!isFinite(tree[top])) continue;
    const D = retourSkis(G, top);
    if (!D) continue;
    const sc = D.S.ski + D.S.desc * 2;
    if (!best || sc > best.sc) best = { sc, i, top, D, arrTop: now + tree[top] / 60 };
  }
  if (!best) return null;
  const { top } = best,
    ok = (/** @type {number} */ m) => !!dijkstra(G, src, [top], m, REGLAGES.lvl);
  let lo = now,
    hi = enMinutes(REGLAGES.close) + 5;
  if (!ok(lo)) return null;
  while (hi - lo > 2) {
    const m = (lo + hi) >> 1;
    ok(m) ? (lo = m) : (hi = m);
  }
  const R1 = dijkstra(G, src, [top], now, REGLAGES.lvl);
  return { ...best, G, latest: lo, R1, S1: resumerTrajet(G, R1) };
}
export async function calculerDerniereDescente() {
  const o = $('#tdLast');
  if (!o || !MA_POSITION) return;
  // réseau de trajets absent : le dire, plutôt que « plus de grande descente possible » (faux)
  if (!(await reseauOuNul())) {
    if ($('#tdLast')) reseauAbsent($('#tdLast'), calculerDerniereDescente);
    return;
  }
  const B = await meilleureDerniereDescente();
  if (!$('#tdLast')) return;
  if (!B) {
    o.innerHTML = brut(
      "<p>Plus de grande descente possible jusqu'à la maison à votre niveau : suivez l'heure limite de retour.</p>"
    );
    return;
  }
  if (B === 'maison') {
    o.innerHTML = brut('<p>Vous êtes à la maison.</p>');
    return;
  }
  const l = REMONTEES[B.i],
    S = B.D.S,
    arr = Math.max(B.arrTop, minutesMaintenant()) + B.D.R.t / 60;
  const names = [...new Set(S.steps.filter(s => s.kind === 'p' && s.lab).map(s => s.lab))].slice(0, 5);
  o.innerHTML = html`<div class="res">
      <div class="big">Par ${l.n}</div>
      <div class="small resn">
        ${B.latest - minutesMaintenant() <= 2 ? 'Partez maintenant' : "Partez d'ici au plus tard à " + heureTexte(B.latest)}
        pour prendre ${l.n}, puis ${distanceTexte(S.ski)} de descente (${Math.round(S.desc)} m D-) jusqu'à la maison. En
        partant maintenant, arrivée vers ${heureTexte(arr)}.
      </div>
    </div>
    <p class="my6 small">Par ${names.join(' → ')}</p>
    <button class="btn acc w100" data-tact="lastshow">Voir sur la carte</button>`;
  derniereDescenteMemo = B;
}
/** @type {DerniereDescente | null} */
let derniereDescenteMemo = null;
export function afficherDerniereDescente() {
  const B = derniereDescenteMemo;
  if (!B) return;
  const l = REMONTEES[B.i];
  const steps = [...B.S1.steps, ...B.D.S.steps];
  afficherTrajet({
    title: 'Dernière descente par ' + l.n,
    sub: `${distanceTexte(B.D.S.ski)} de descente · ${Math.round(B.D.S.desc)} m D- · montée au plus tard vers ${heureTexte(B.latest)}`,
    segs: [...coordonneesTrajet({ G: B.G, R: B.R1 }), ...coordonneesTrajet({ G: B.G, R: B.D.R })],
    steps,
    num: true
  });
  afficherEcran('vMap');
}
