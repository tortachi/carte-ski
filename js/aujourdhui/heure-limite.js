// @ts-check
/*
 * « Rentrer à la maison » : l'heure limite pour rentrer depuis la dernière position connue, un seul bouton
 * pour créer le trajet retour, et la dernière descente idéale quand il est l'heure.
 */
import { ecouter } from '../base/evenements.js';
import { $, brut, dureeTexte, enMinutes, heureTexte, html, squelette } from '../base/outils.js';
import { VILLAGES } from '../base/plan-officiel.js';
import { minutesMaintenant } from '../base/temps.js';
import { DERNIERE_POSITION, MA_POSITION, REGLAGES } from '../etat.js';
import { positionFiable } from '../logique/gps.js';
import { agePosition, ventDepasse } from '../logique/retour.js';
import { texteVent } from '../ouvertures/interface.js';
import { dernierDepart, noeudsDuLieu, reseauAbsent, reseauOuNul } from '../trajet/calcul.js';
import { memeEndroit } from '../logique/marche.js';
import { minutesSoir, remonteesFermees } from '../trajet/horaires.js';
import { encoreEnHautHTML } from '../trajet/encore-en-haut.js';
import { retourDeNuit } from '../trajet/navettes.js';
import { bloc, carteJour } from './cartes.js';

// la position utilisée : la position fraîche, sinon la dernière connue (le GPS peut avoir perdu le signal)
export const positionConnue = () => MA_POSITION || DERNIERE_POSITION;

// position gardée depuis trop longtemps (GPS éteint le matin, appli rouverte l'après-midi) : on ne calcule rien avec
export const positionPerimee = () => agePosition(positionConnue(), Date.now()).perimee;
export const textePerimee = () =>
  `Votre dernière position date d'il y a ${dureeTexte(agePosition(positionConnue(), Date.now()).minutes * 60)} : trop ancienne pour calculer le retour.`;
// la carte montre un calcul sans position actuelle : la première position reçue la refait
let attendPosition = true;
/** @typedef {NonNullable<ReturnType<typeof dernierDepart>>} HeureLimite */

// « Partir avant 16:05 » : A = âge de la position utilisée, écrit quand elle n'est plus fraîche
/** @type {(D: HeureLimite, A: ReturnType<typeof agePosition>) => string} */
function heureLimiteHTML(D, A) {
  if (D.free)
    return html`<div class="res">
      <div class="big">Retour à skis, sans remontée</div>
      <div class="small resn">
        Environ ${dureeTexte(D.skiT)} : pas d'heure limite (rentrez avant la fermeture des pistes).
      </div>
    </div>`;
  const left = D.ski !== null ? D.ski - minutesMaintenant() : null;
  const passee = left !== null && left <= 0 && left > -600,
    m = minutesMaintenant(),
    h = [];
  if (D.ski !== null)
    h.push(
      html`<div class="res ${left < 30 && left > -600 ? 'bg-r' : 'bg-head'}">
        <div class="big">
          ${passee ? 'Dernier départ à ' + heureTexte(D.ski) + ' : passé' : 'Partir avant ' + heureTexte(D.ski)}
        </div>
        <div class="small resn">
          ${A.vieille ? 'Depuis votre dernière position' : 'Depuis votre position'}, trajet ${dureeTexte(D.skiT)} au
          niveau ${['', 'bleu', 'rouge', 'noir'][REGLAGES.lvl]}, marge de 5 min
          comprise${left > 0 && left < 600 ? ' · il reste ' + dureeTexte(left * 60) : passee ? ' · liaison probablement ratée' : ''}.
        </div>
      </div>`
    );
  // vent fort prévu : deuxième heure limite, si les remontées exposées (liaisons) ferment avec le vent
  if (D.skiVent !== null && D.skiVent !== undefined)
    h.push(
      html`<div class="warn ouvw">
        💨 ${texteVent()} :
        ${ventDepasse(D.skiVent, minutesMaintenant()) ? 'partez dès que possible. Si les liaisons ferment, plus de retour à skis : train violet ou navette.' : html`si les liaisons ferment, partir avant <b>${heureTexte(D.skiVent)}</b>.`}
        ${D.busVent !== null && D.busVent !== undefined && D.busVent >= minutesMaintenant() ? html` Train violet au plus tard à ${heureTexte(D.busVent)}.` : ''}
      </div>`
    );
  if (D.bus !== null && D.bus >= m && (D.ski === null || D.bus > D.ski + 10))
    h.push(
      html`<div class="warn">
        ${D.ski === null ? 'Liaison à skis fermée' : 'Plan B si vous ratez la liaison'} : train violet gratuit, partir
        au plus tard à ${heureTexte(D.bus)}.
      </div>`
    );
  return html`${h}`;
}
// seule : carte à part (le matin, entre « Itinéraire » et la météo) ; sinon bloc dans la carte « Itinéraire »
/** @type {(seule?: boolean) => string} */
export function carteHeureLimite(seule) {
  const home = (VILLAGES.find(v => v[0] === REGLAGES.home) || VILLAGES[0])[1],
    m = minutesMaintenant(),
    last = m >= 840 && m <= enMinutes(REGLAGES.close) + 10;
  const titre = html`Rentrer à la maison <small class="resume" id="tdHomeSum"></small>`,
    corps = html`<p class="small mt0">
        Vers <b>${home}</b> depuis votre dernière position. Liaisons jusqu'à ${REGLAGES.link}, autres remontées jusqu'à
        ${REGLAGES.close}.
      </p>
      <div id="tdDead">
        <div id="tdDeadR">
          ${
            positionConnue()
              ? squelette('Calcul…', 2)
              : brut('<p class="small">Pas encore de position : le GPS la fournit dès qu’il capte.</p>')
          }
        </div>
      </div>
      <button class="btn acc w100 mt8" data-tact="homego">Créer le trajet retour</button>${
        last
          ? html`<h4 class="sub">Dernière descente idéale</h4>
              <div id="tdLast">
                ${positionConnue() ? squelette('Calcul…', 2) : brut('<p class="small">La plus belle descente qui finit à la maison : elle se calcule depuis votre position GPS.</p>')}
              </div>`
          : ''
      }`;
  return seule ? carteJour(titre, corps, 'tdHome', true) : bloc(titre, corps, 'tdHome');
}
export async function calculerHeureLimite() {
  const o = $('#tdDeadR'),
    P = positionConnue();
  if (!o || !P) return;
  const G = await reseauOuNul();
  if (!$('#tdDeadR') || !positionConnue()) return;
  // avant : « Calcul… » restait affiché sans fin
  if (!G) {
    reseauAbsent($('#tdDeadR'), calculerHeureLimite);
    return;
  }
  const src = noeudsDuLieu(G, 'gps:', true),
    dst = noeudsDuLieu(G, 'home:');
  const A = agePosition(P, Date.now());
  attendPosition = !MA_POSITION || A.vieille;
  if (A.perimee) {
    resumeRetourMaison(null);
    o.innerHTML = html`<div class="warn">
      ${textePerimee()} Touchez « Créer le trajet retour » pour relancer le GPS.
    </div>`;
    return;
  }
  if (!positionFiable(P)) {
    resumeRetourMaison(null);
    o.innerHTML = brut(
      '<div class="warn">Position GPS trop imprécise pour calculer l’heure de retour : réessayez à découvert.</div>'
    );
    return;
  }
  if (!src.length) {
    o.innerHTML = brut('<div class="warn">Votre position est trop loin des pistes pour calculer le retour.</div>');
    return;
  }
  if (memeEndroit(src, dst)) {
    if ($('#tdHomeSum')) $('#tdHomeSum').textContent = '· vous y êtes';
    o.innerHTML = brut('<p>Vous êtes déjà à la maison.</p>');
    return;
  }
  // au village, les navettes du soir ramènent encore : pas d'heure limite
  const nuit = retourDeNuit(G, src, dst);
  if (nuit) {
    const arrivee = nuit.dep === minutesSoir() ? heureTexte(nuit.dep + nuit.t / 60) : '';
    if ($('#tdHomeSum')) $('#tdHomeSum').textContent = '· en navette' + (arrivee && `, arrivée ${arrivee}`);
    o.innerHTML = html`<div class="res">
      <div class="big">${arrivee ? `En navette, arrivée ${arrivee}` : 'Retour en navette'}</div>
      <div class="small resn">
        ${arrivee ? 'En partant maintenant de' : 'Des navettes ramènent encore après 19 h, depuis'} votre
        ${A.vieille ? 'dernière ' : ''}position. Horaires : « Créer le trajet retour ».
      </div>
    </div>`;
    return;
  }
  const D = dernierDepart(G, src, dst, REGLAGES.lvl);
  resumeRetourMaison(D);
  if (!D) {
    o.innerHTML = html`<div class="warn">Pas de trajet vers la maison à votre niveau depuis votre position.</div>
      ${remonteesFermees() && MA_POSITION ? encoreEnHautHTML(G) : ''}`;
    return;
  }
  // trop tard pour rentrer, et encore en montagne : où descendre d'abord
  const m = minutesMaintenant(),
    trop = !D.free && !((D.ski ?? -1) >= m || (D.bus ?? -1) >= m);
  o.innerHTML = html`${heureLimiteHTML(D, A)}${trop && remonteesFermees() && MA_POSITION ? encoreEnHautHTML(G) : ''}${A.vieille ? html`<div class="warn">Position relevée <b>il y a ${dureeTexte(A.minutes * 60)}</b>. Si vous avez bougé depuis, cette heure n'est plus bonne.</div>` : ''}`;
}
// L'essentiel du retour dans le titre de la carte « Rentrer à la maison », lisible même repliée
/** @type {(D: HeureLimite | null) => void} */
function resumeRetourMaison(D) {
  const el = $('#tdHomeSum');
  if (!el) return;
  if (!D) el.textContent = '';
  else if (D.free) el.textContent = '· à skis, sans remontée';
  else if (D.ski !== null && D.ski >= minutesMaintenant())
    el.textContent = '· partir avant ' + heureTexte(D.ski) + (D.skiVent != null ? ' · 💨 vent' : '');
  else if (D.bus !== null && D.bus >= minutesMaintenant()) el.textContent = '· train violet avant ' + heureTexte(D.bus);
  else el.textContent = '· retour difficile';
}
ecouter('heure-limite', calculerHeureLimite);
ecouter('position', () => {
  if (!MA_POSITION || !attendPosition || agePosition(MA_POSITION, Date.now()).vieille) return;
  attendPosition = false;
  calculerHeureLimite();
});
// écran laissé ouvert : l'âge de la position avance
setInterval(() => attendPosition && $('#vToday').classList.contains('on') && calculerHeureLimite(), 60e3);
