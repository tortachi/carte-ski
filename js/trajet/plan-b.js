// @ts-check
/*
 * Résultat d'un trajet : marge avant la fermeture de chaque remontée, « si cette remontée ferme, passez par là », et
 * files d'attente probables. Le plan B n'est calculé que lorsqu'on l'ouvre (un calcul par remontée).
 */
import { $, dureeTexte, heureTexte, html } from '../base/outils.js';
import { lireAttentes } from '../gps/attentes.js';
import { REMONTEES } from '../etat.js';
import { attenteVers, departCharge } from '../logique/affluence.js';
import { COURTE, plusCourte } from '../logique/marges.js';
import { departDemain, dijkstra, margesTrajet } from './calcul.js';
import { resumerTrajet } from './etapes.js';
import { evitesChoisis } from './preferences.js';
/** @typedef {import('../logique/reseau.js').Reseau} Reseau */
/** @typedef {import('../logique/itineraire.js').Trajet} Trajet */
/** @typedef {import('../logique/marges.js').Marge} Marge */
/** @typedef {import('./calcul.js').OptionsTrajet} OptionsTrajet */
const A_DIRE = 60; // minutes : une marge plus large ne s'affiche que pour les liaisons
const LONGUE_FILE = 10; // minutes

/** Sous le nom de la remontée, dans la liste des étapes. @type {(marges: Marge[], s: import('./etapes.js').Etape) => any} */
export function margeEtape(marges, s) {
  const m = s.kind === 'l' && marges.find(x => REMONTEES[x.i].id === s.id);
  if (!m || (!m.liaison && m.reste > A_DIRE)) return '';
  return html`<small class="marge${m.reste <= COURTE ? ' jtard' : ''}"
    >${m.reste <= COURTE ? '⚠ ' : ''}Ferme à ${heureTexte(m.ferme)} ·
    ${m.reste < 1 ? 'aucune marge' : `${dureeTexte(m.reste * 60)} de marge`}</small
  >`;
}
/** En tête : la remontée qui décide de tout, si l'on risque de la rater. @type {(marges: Marge[], dep: number) => any} */
export function margeCourteHTML(marges, dep) {
  const m = plusCourte(marges);
  if (!m || m.reste > COURTE) return '';
  return html`<div class="warn" role="alert">
    <b>Marge courte : ${m.reste < 1 ? 'aucune' : `${m.reste} min`}</b> à ${REMONTEES[m.i].n}, qui ferme à
    ${heureTexte(m.ferme)}. Partez avant ${heureTexte(Math.floor(dep + Math.max(0, m.reste)))}, sans arrêt en route.
  </div>`;
}
/** Files probables : d'abord ce que l'on a vraiment attendu, sinon la règle du matin. @type {(R: Trajet, marges: Marge[]) => any} */
export function affluenceHTML(R, marges) {
  const attentes = lireAttentes(),
    vues = marges.flatMap(m => {
      const a = attenteVers(attentes, REMONTEES[m.i].n, m.arrive);
      return a && a.min >= LONGUE_FILE
        ? [`${REMONTEES[m.i].n} (${a.min} min, ${a.fois} passage${a.fois > 1 ? 's' : ''})`]
        : [];
    });
  if (vues.length)
    return html`<div class="ouvt">
      Longue attente déjà relevée par vos traces vers cette heure : ${vues.join(', ')}.
    </div>`;
  const [m] = marges;
  // première remontée prise dès le départ : celle du village
  return m && m.arrive - R.dep < 15 && departCharge(m.arrive)
    ? html`<div class="ouvt">
        Heure chargée au départ des villages, en règle générale : pour attendre moins, partez à l’ouverture ou après 10
        h 15.
      </div>`
    : '';
}
export const planBHTML = (/** @type {Marge[]} */ marges) =>
  marges.length
    ? html`<details class="more" id="rPlanB">
        <summary>Plan B : si une remontée ferme</summary>
        <div id="rPlanBOut"></div>
      </details>`
    : '';
/** Autre chemin depuis le pied de la remontée m, sans elle. @type {(G: Reseau, m: Marge, dst: import('../logique/marche.js').Noeuds, lvl: number, opt: OptionsTrajet) => { R: Trajet, bus: boolean } | null} */
function autreChemin(G, m, dst, lvl, opt) {
  const deja = evitesChoisis(),
    evites = { pistes: deja?.pistes ?? new Set(), remontees: new Set([...(deja?.remontees ?? []), m.i]) },
    chercher = (/** @type {OptionsTrajet} */ o) =>
      dijkstra(G, [m.noeud], dst, m.arrive, lvl, { ...opt, gout: 'rapide', evites, ...o }),
    R = chercher({});
  if (R) return { R, bus: false };
  // navettes refusées par le réglage : mieux vaut les proposer que de laisser quelqu'un bloqué
  const B = chercher({ noBus: false });
  return B && { R: B, bus: true };
}
/** @type {(G: Reseau, R: Trajet, marges: Marge[], dst: import('../logique/marche.js').Noeuds, lvl: number, opt: OptionsTrajet) => any} */
function contenuPlanB(G, R, marges, dst, lvl, opt) {
  const arrivee = R.dep + R.t / 60;
  return html`<ul class="planb">
      ${marges.map(m => {
        const B = autreChemin(G, m, dst, lvl, opt),
          nom = html`<b>Si ${REMONTEES[m.i].n} ferme</b>`;
        if (!B)
          return html`<li>
            ${nom} : aucun autre chemin à cette heure et à votre niveau. Demandez au personnel de la remontée.
          </li>`;
        const { steps } = resumerTrajet(G, B.R),
          par = steps.filter(s => s.kind !== 'p' && s.kind !== 'w').map(s => s.lab.replace(/ \(via .*?\)/, '')),
          plus = Math.round(m.arrive + B.R.t / 60 - arrivee);
        return html`<li>
          ${nom} :
          ${par.length ? par.join(', puis ') : steps.some(s => s.kind === 'p') ? 'à skis, sans autre remontée' : 'à pied'}.
          Arrivée ${heureTexte(m.arrive + B.R.t / 60)}${plus > 0 ? ` (+${dureeTexte(plus * 60)})` : ''}.
        </li>`;
      })}
    </ul>
    <p class="small">
      Depuis le pied de chaque remontée, à l’heure prévue. Heures de fermeture habituelles ou publiées.
    </p>`;
}
/** Calcul à l'ouverture, une seule fois. @type {(G: Reseau, R: Trajet, marges: Marge[], dst: import('../logique/marche.js').Noeuds, lvl: number, opt: OptionsTrajet) => void} */
export function brancherPlanB(G, R, marges, dst, lvl, opt) {
  const d = $('#rPlanB');
  if (!d) return;
  d.addEventListener('toggle', () => {
    const zone = $('#rPlanBOut');
    if (d.open && zone && !zone.innerHTML) zone.innerHTML = contenuPlanB(G, R, marges, dst, lvl, opt);
  });
}
/** Marges d'un trajet à remontées, sauf à pied. @type {(G: Reseau, R: Trajet) => Marge[]} */
export const margesAffichees = (G, R) => (R.path.length ? margesTrajet(G, R, departDemain(R.dep)) : []);
