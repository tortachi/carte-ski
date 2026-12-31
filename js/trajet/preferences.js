// @ts-check
/*
 * Préférence de trajet (plus de descente, moins de remontées, au soleil) et pistes ou remontées à éviter : réglage,
 * calcul avec ces choix, et ce qui s'affiche dans le résultat. L'heure limite de retour n'en tient pas compte : elle
 * doit rester la vraie.
 */
import { signaler } from '../base/evenements.js';
import { $, avertir, choisir, distanceTexte, dureeTexte, html, tableau } from '../base/outils.js';
import { ecrire, lire } from '../base/stockage.js';
import { parId, PISTES, REGLAGES, REMONTEES } from '../etat.js';
import { descenteSkis } from '../logique/detour.js';
import { estPlat, soleilPiste } from '../logique/gouts.js';
import { dijkstra, trajetPrefere } from './calcul.js';
/** @typedef {import('../logique/reseau.js').Reseau} Reseau */
/** @typedef {import('../logique/itineraire.js').Trajet} Trajet */
/** @typedef {import('../logique/marche.js').Noeuds} Noeuds */
/** @typedef {import('../logique/gouts.js').Gout} Gout */
/** @typedef {import('./calcul.js').OptionsTrajet} OptionsTrajet */
/** @type {Record<Gout, string>} */
const NOM_GOUT = {
  rapide: 'Le plus rapide',
  descente: 'Plus de descente',
  remontees: 'Moins de remontées',
  soleil: 'Pistes au soleil',
  noires: 'Plus de pistes noires',
  douces: 'Pistes faciles',
  plats: 'Sans longs plats',
  peuski: 'Le moins de ski possible'
};
const CLE = 'tvi3.evite';
/** Identifiants des pistes et remontées évitées ; relus à chaque fois, un autre onglet a pu les changer. @type {() => string[]} */
export const idsEvites = () => tableau(lire(CLE, [])).filter(id => typeof id === 'string' && !!parId[id]);
/** La préférence ne compte qu'à skis. @type {() => Gout} */
export const goutChoisi = () => (REGLAGES.mode === 'ski' ? REGLAGES.gout || 'rapide' : 'rapide');
/** Pour le titre des options : « plus de descente · 2 évitées ». @type {() => (string | false)[]} */
export const resumePreferences = () => {
  const n = idsEvites().length,
    gout = goutChoisi();
  return [gout !== 'rapide' && NOM_GOUT[gout].toLowerCase(), n > 0 && `${n} évitée${n > 1 ? 's' : ''}`];
};
/** @type {() => import('../logique/gouts.js').Evites | null} */
export function evitesChoisis() {
  const ids = idsEvites();
  if (!ids.length) return null;
  const indices = (/** @type {{ id: string }[]} */ l) => new Set(l.flatMap((x, i) => (ids.includes(x.id) ? [i] : [])));
  return { pistes: indices(PISTES), remontees: indices(REMONTEES) };
}
/**
 * Le plus rapide sans les pistes et remontées évitées ; si rien d'autre ne passe, on les reprend (évitées : false).
 * @type {(G: Reseau, src: Noeuds, dst: Noeuds, dep: number, maxr: number, opt?: OptionsTrajet) => Trajet | null}
 */
export function trajetSansEvites(G, src, dst, dep, maxr, opt = {}) {
  const evites = evitesChoisis();
  return (evites && dijkstra(G, src, dst, dep, maxr, { ...opt, evites })) || dijkstra(G, src, dst, dep, maxr, opt);
}
/** Le même, selon la préférence choisie. @type {typeof trajetSansEvites} */
export function trajetChoisi(G, src, dst, dep, maxr, opt = {}) {
  const evites = evitesChoisis(),
    gout = opt.gout ?? goutChoisi();
  return (
    (evites && trajetPrefere(G, src, dst, dep, maxr, { ...opt, gout, evites })) ||
    trajetPrefere(G, src, dst, dep, maxr, { ...opt, gout })
  );
}
/** Part des pistes au soleil sur ce trajet, de 0 à 100. @type {(G: Reseau, R: Trajet) => number} */
function partAuSoleil(G, R) {
  let total = 0,
    soleil = 0;
  for (const j of R.path) {
    if (G.ty[j] !== 0) continue;
    total += G.ln[j];
    soleil += G.ln[j] * soleilPiste(PISTES[G.rf[j]].sun, R.dep + R.dist[G.fr[j]] / 60);
  }
  return total ? Math.round((soleil / total) * 100) : 0;
}
/** Mètres de pistes de ces couleurs. @type {(G: Reseau, R: Trajet, couleurs: string) => string} */
const surCouleurs = (G, R, couleurs) =>
  distanceTexte(R.path.reduce((s, j) => s + (G.ty[j] === 0 && couleurs.includes(PISTES[G.rf[j]].c) ? G.ln[j] : 0), 0));
/** Mètres à skis, ou seulement sur du plat. @type {(G: Reseau, R: Trajet, plat?: boolean) => string} */
const metresSkis = (G, R, plat) =>
  distanceTexte(R.path.reduce((s, j) => s + (G.ty[j] === 0 && (!plat || estPlat(G, j)) ? G.ln[j] : 0), 0));
/** @type {(G: Reseau, R: Trajet) => number} */
const nbRemontees = (G, R) => R.path.filter(j => G.ty[j] === 1 || G.ty[j] === 3).length;
/** Ce que la préférence change par rapport au plus rapide. @type {(G: Reseau, R: Trajet, rapide: Trajet | null, gout: Gout) => any} */
export function preferenceHTML(G, R, rapide, gout) {
  if (gout === 'rapide' || !rapide || !R.path.length) return '';
  const pareil = rapide.path.length === R.path.length && rapide.path.every((j, i) => j === R.path[i]);
  if (pareil) return html`<div class="ouvt">${NOM_GOUT[gout]} : c’est déjà le trajet le plus rapide.</div>`;
  const plus = R.t - rapide.t,
    m = Math.round((descenteSkis(G, R.path) - descenteSkis(G, rapide.path)) / 10) * 10,
    /** @type {Record<string, string>} */
    gain = {
      descente: `${m >= 0 ? '+' : ''}${m} m de descente`,
      remontees: `${nbRemontees(G, R)} au lieu de ${nbRemontees(G, rapide)}`,
      soleil: `${partAuSoleil(G, R)} % des pistes au soleil (${partAuSoleil(G, rapide)} % au plus rapide)`,
      noires: `${surCouleurs(G, R, 'n')} de noires (${surCouleurs(G, rapide, 'n')} au plus rapide)`,
      douces: `${surCouleurs(G, R, 'vb')} de vertes et bleues (${surCouleurs(G, rapide, 'vb')} au plus rapide)`,
      plats: `${metresSkis(G, R, true)} de plat (${metresSkis(G, rapide, true)} au plus rapide)`,
      peuski: `${metresSkis(G, R)} à skis (${metresSkis(G, rapide)} au plus rapide)`
    };
  return html`<div class="alt">
    <span><b>${NOM_GOUT[gout]}</b> : ${gain[gout]}, ${plus >= 60 ? '+' + dureeTexte(plus) : 'même durée'}</span
    ><button type="button" class="btn ghost" id="rRapide">Le plus rapide</button>
  </div>`;
}
/** Ce qui est évité, ou ne peut pas l'être, et de quoi éviter une étape. @type {(steps: import('./etapes.js').Etape[]) => any} */
export function evitesHTML(steps) {
  const ids = idsEvites(),
    prises = ids.filter(id => steps.some(s => s.id === id)),
    evitables = [...new Map(steps.flatMap(s => (s.id && !ids.includes(s.id) ? [[s.id, s.lab]] : [])))];
  return html`${
    prises.length
      ? html`<div class="warn" role="alert">
          Impossible d’éviter ${prises.map(id => parId[id].n || 'une piste sans nom').join(', ')} : aucun autre chemin à
          cette heure et à ce niveau.
        </div>`
      : ''
  }${
    evitables.length
      ? html`<details class="more" id="rEviter">
          <summary>Éviter une piste ou une remontée</summary>
          <div class="row">
            ${evitables.map(([id, lab]) => html`<button type="button" class="btn ghost" data-evite="${id}">Pas ${lab}</button>`)}
          </div>
        </details>`
      : ''
  }`;
}
/** Options d'« Aller à… » : préférence et liste des évitées. */
export function afficherPreferences() {
  const ids = idsEvites();
  $('#rGout').value = REGLAGES.gout || 'rapide';
  $('#rGoutF').hidden = REGLAGES.mode !== 'ski';
  $('#rEvites').innerHTML = ids.length
    ? html`<p class="small">
          Évitées dans vos trajets (l’heure limite de retour n’en tient pas compte). Touchez pour les remettre :
        </p>
        <div class="row">
          ${ids.map(
            id =>
              html`<button type="button" class="btn ghost" data-evite="${id}">
                ${parId[id].n || 'Piste sans nom'} ✕
              </button>`
          )}
        </div>`
    : '';
}
/** Ajoute ou retire une piste ou une remontée évitée. @type {(id: string) => void} */
function basculerEvite(id) {
  const ids = idsEvites(),
    nom = parId[id]?.n || 'Cette piste',
    etait = ids.includes(id);
  if (!ecrire(CLE, etait ? ids.filter(x => x !== id) : [...ids, id]))
    return void avertir('Mémoire du téléphone pleine : choix non enregistré', true);
  avertir(etait ? `${nom} peut de nouveau servir` : `${nom} : évitée dans vos trajets`);
  signaler('preferences');
  signaler('trajet-change');
}
// Posé une fois par initialiserPreferences(), appelée par js/main.js
export function initialiserPreferences() {
  $('#rGout').onchange = (/** @type {any} */ e) => {
    REGLAGES.gout = /** @type {Gout} */ (choisir(e.target.value, Object.keys(NOM_GOUT), 'rapide'));
    ecrire('tvi3.set', REGLAGES);
    signaler('preferences');
    signaler('trajet-change');
  };
  document.addEventListener('click', e => {
    const b = /** @type {any} */ (e.target).closest?.('[data-evite]');
    if (b) basculerEvite(b.dataset.evite);
  });
}
