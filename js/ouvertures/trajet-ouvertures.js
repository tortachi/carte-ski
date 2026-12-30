// @ts-check
/*
 * Ouvertures des remontées dans le résultat d'un trajet : remontées vérifiées ou non, fermetures évitées,
 * marques des étapes (💨, ?), et solutions de secours quand plus aucune liaison à skis ne passe.
 */
import { brut, dureeTexte, heureTexte, html } from '../base/outils.js';
import { REMONTEES } from '../etat.js';
import { TRAIN_VIOLET } from '../logique/itineraire.js';
import { dijkstra, dijkstraSansOuvertures } from '../trajet/calcul.js';
import { horairesNavettes } from '../trajet/horaires.js';
import { etatRemontee, fraicheurOuvertures, risqueVentDuJour } from './etat-ouvertures.js';
import { ageTexte, estExposee, estFermee } from './interface.js';

/** @typedef {import('../logique/reseau.js').Reseau} Reseau */
/** @typedef {import('../logique/itineraire.js').Trajet} Trajet */
/** @typedef {import('../trajet/calcul.js').OptionsTrajet} OptionsTrajet */

/** @type {(G: Reseau, R: Trajet) => number[]} */
const remonteesDuTrajet = (G, R) => [...new Set(R.path.filter(j => G.ty[j] === 1 || G.ty[j] === 3).map(j => G.rf[j]))];

// Ligne sous la durée : « Remontées vérifiées à 10:42 » ou « non vérifiées », et fermetures contournées
/** @type {(G: Reseau, R: Trajet, src: number[], dst: number[], dep: number, lvl: number, opt?: OptionsTrajet) => any} */
export function ouverturesTrajetHTML(G, R, src, dst, dep, lvl, opt) {
  const ids = remonteesDuTrajet(G, R).map(i => REMONTEES[i].id);
  if (!ids.length) return '';
  const f = fraicheurOuvertures(),
    verifiees = ids.every(id => {
      const r = etatRemontee(id);
      return r && r.e !== '?';
    });
  // données vérifiées mais anciennes : on le dit, au lieu d'afficher une heure de vérification qui paraît récente
  const ligne = verifiees
    ? f.niveau === 'vieux'
      ? html`<div class="ouvt">⚠ Remontées vérifiées ${ageTexte(f.age)} : l'état a pu changer</div>`
      : html`<div class="ouvt ok">
          ✓ Remontées
          vérifiées${f.genere && f.niveau !== 'theorie' ? ' à ' + new Date(f.genere).toLocaleTimeString('fr-FR', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit' }) : ''}
        </div>`
    : html`<div class="ouvt">⚠ Remontées non vérifiées : heures habituelles</div>`;
  // le trajet qu'on aurait pris sans les fermetures : quelles remontées évite-t-on, pour combien de temps ?
  let evite = '';
  const R0 = dijkstraSansOuvertures(G, src, dst, dep, lvl, opt);
  if (R0) {
    const fermees = remonteesDuTrajet(G, R0).filter(i => estFermee(REMONTEES[i].id));
    if (fermees.length) {
      const plus = Math.round((R.t - R0.t) / 60);
      evite = html`<div class="ouvt">
        ⛔ Évite ${fermees.map(i => REMONTEES[i].n).join(', ')}
        (fermée${fermees.length > 1 ? 's' : ''})${plus > 0 && (!opt?.gout || opt.gout === 'rapide') ? ` · +${plus} min` : ''}
      </div>`;
    }
  }
  return html`${ligne}${evite}`;
}
// Marque après le nom d'une remontée dans les étapes : 💨 exposée un jour de vent, ? état inconnu
/** @param {{ kind: string, id?: string | null }} s */
export function marqueEtape(s) {
  if (s.kind !== 'l' || !s.id) return '';
  const l = REMONTEES.find(x => x.id === s.id),
    r = etatRemontee(s.id);
  if (l && estExposee(l) && risqueVentDuJour().niveau) return brut(' <span title="peut fermer avec le vent">💨</span>');
  if (!r || r.e === '?' || r.e === 'r') return brut(' <span class="small" title="état non vérifié">?</span>');
  return '';
}
// Aucun trajet : si des remontées sont fermées, proposer navette, train violet et secours au lieu d'un simple échec
/** @type {(G: Reseau, src: number[], dst: number[], dep: number, lvl: number) => any} */
export function secoursSansTrajet(G, src, dst, dep, lvl) {
  if (!REMONTEES.some(l => estFermee(l.id))) return '';
  const R = dijkstra(G, src, dst, dep, lvl, { noBus: false, navettes: horairesNavettes(G, dep) });
  const trains = [...TRAIN_VIOLET[0], ...TRAIN_VIOLET[1]].filter(t => t > dep).sort((a, b) => a - b);
  return html`<div class="card ouvc fort">
    <h3>Plus de liaison à skis</h3>
    <p>Des remontées nécessaires sont fermées. Voici comment rentrer :</p>
    <ul class="ouvl">
      ${R ? html`<li><b>Avec navette ou train violet</b> : ${dureeTexte(R.t)}, arrivée ${heureTexte(dep + R.t / 60)}. <button class="lnk" data-ouvtr="bus">Voir ce trajet</button></li>` : ''}
      ${trains.length ? html`<li><b>Train violet</b> (gratuit, Tignes 1800 ↔ Val d'Isère) : prochain départ ${heureTexte(trains[0])}.</li>` : html`<li>Plus de train violet aujourd'hui.</li>`}
      <li><b>Taxi</b> : demandez au personnel des remontées ou à l'office de tourisme.</li>
      <li><b>Blessé ou bloqué en montagne</b> : <button class="lnk" data-ouvtr="sos">Ouvrir SOS</button></li>
    </ul>
  </div>`;
}
