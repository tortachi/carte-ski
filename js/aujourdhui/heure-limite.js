/*
 * « Rentrer à la maison » : l'heure limite pour rentrer (depuis la position GPS ou un point choisi),
 * la dernière descente idéale et l'itinéraire vers la maison.
 */
import { ecouter } from '../base/evenements.js';
import { $, brut, dureeTexte, enMinutes, GPS_DISPONIBLE, heureTexte, html, squelette } from '../base/outils.js';
import { VILLAGES } from '../base/plan-officiel.js';
import { minutesMaintenant } from '../base/temps.js';
import { MA_POSITION, REGLAGES } from '../etat.js';
import { positionFiable } from '../logique/gps.js';
import { ventDepasse } from '../logique/retour.js';
import { texteVent } from '../ouvertures/interface.js';
import { dernierDepart, noeudsDuLieu, reseauAbsent, reseauOuNul } from '../trajet/calcul.js';
import { bloc } from './cartes.js';

// « Partir avant 16:05 » : même affichage depuis la position GPS ou depuis un point choisi
function heureLimiteHTML(D, gps) {
  if (D.free)
    return html`<div class="res">
      <div class="big">Retour à skis, sans remontée</div>
      <div class="small resn">
        Environ ${dureeTexte(D.skiT)} : pas d'heure limite (rentrez avant la fermeture des pistes).
      </div>
    </div>`;
  const left = D.ski !== null ? D.ski - minutesMaintenant() : null;
  const h = [];
  if (D.ski !== null)
    h.push(
      html`<div class="res ${left < 30 && left > -600 ? 'bg-r' : 'bg-head'}">
        <div class="big">Partir avant ${heureTexte(D.ski)}</div>
        <div class="small resn">
          ${gps ? 'Depuis votre position' : 'Depuis ce point'}, trajet ${dureeTexte(D.skiT)} au niveau
          ${['', 'bleu', 'rouge', 'noir'][REGLAGES.lvl]}, marge de 5 min
          comprise${left > 0 && left < 600 ? ' · il reste ' + dureeTexte(left * 60) : left <= 0 && left > -600 ? ' · liaison probablement ratée' : ''}.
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
  if (D.bus !== null && (D.ski === null || D.bus > D.ski + 10))
    h.push(
      html`<div class="warn">
        ${D.ski === null ? 'Liaison à skis fermée' : 'Plan B si vous ratez la liaison'} : train violet gratuit, partir
        au plus tard à ${heureTexte(D.bus)}.
      </div>`
    );
  return html`${h}`;
}
export function carteHeureLimite() {
  const home = (VILLAGES.find(v => v[0] === REGLAGES.home) || VILLAGES[0])[1],
    m = minutesMaintenant(),
    last = m >= 840 && m <= enMinutes(REGLAGES.close) + 10;
  let from = '';
  if (!MA_POSITION) {
    const o = [...$('#rFrom').options].filter(x => x.value && !/^(gps|home|pick):$/.test(x.value));
    if (!o.some(x => x.value === departHeureLimite)) departHeureLimite = '';
    // pas de point imposé par défaut : sinon la carte affichait une erreur avant tout choix
    from = html`<label for="tdFrom">Depuis</label
      ><select id="tdFrom">
        <option value="">Choisir un point de départ…</option>
        ${o.map(x => html`<option value="${x.value}" ${x.value === departHeureLimite ? ' selected' : ''}>${x.textContent}</option>`)}</select
      >${GPS_DISPONIBLE ? brut('<button class="btn ghost mt8" data-tact="gps">Utiliser ma position</button>') : ''}`;
  }
  return bloc(
    html`Rentrer à la maison <small class="resume" id="tdHomeSum"></small>`,
    html`<p class="small mt0">
        Vers <b>${home}</b> : liaisons jusqu'à ${REGLAGES.link}, autres remontées jusqu'à ${REGLAGES.close} au plus tard
        (réglables dans « Séjour »). Certaines ferment plus tôt : heure sur leur fiche, à vérifier sur place.
      </p>
      ${from}
      <div id="tdDead"><div id="tdDeadR">${MA_POSITION ? squelette('Calcul…', 2) : ''}</div></div>
      <button class="btn ghost w100 mt8" data-tact="homego">Itinéraire vers la maison</button>${
        last
          ? html`<h4 class="sub">Dernière descente idéale</h4>
              <div id="tdLast">
                ${MA_POSITION ? squelette('Calcul…', 2) : brut('<p class="small">La plus belle descente qui finit à la maison : elle se calcule depuis votre position GPS.</p>')}
              </div>`
          : ''
      }`,
    'tdHome'
  );
}
export let departHeureLimite = '';
document.addEventListener('change', e => {
  if (e.target && e.target.id === 'tdFrom') {
    departHeureLimite = e.target.value;
    heureLimiteMaison();
  }
});
export async function calculerHeureLimite() {
  if (!MA_POSITION) {
    heureLimiteMaison();
    return;
  }
  const o = $('#tdDeadR');
  if (!o) return;
  const f = $('#tdFrom');
  if (f) {
    f.previousElementSibling.remove();
    if (f.nextElementSibling && f.nextElementSibling.dataset.tact === 'gps') f.nextElementSibling.remove();
    f.remove();
  }
  const G = await reseauOuNul();
  if (!MA_POSITION || !$('#tdDeadR')) return;
  // avant : « Calcul… » restait affiché sans fin
  if (!G) {
    reseauAbsent($('#tdDeadR'), calculerHeureLimite);
    return;
  }
  const src = noeudsDuLieu(G, 'gps:', true),
    dst = noeudsDuLieu(G, 'home:');
  if (!positionFiable(MA_POSITION)) {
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
  if (src.some(s => dst.includes(s))) {
    if ($('#tdHomeSum')) $('#tdHomeSum').textContent = '· vous y êtes';
    o.innerHTML = brut('<p>Vous êtes déjà à la maison.</p>');
    return;
  }
  const D = dernierDepart(G, src, dst, REGLAGES.lvl);
  resumeRetourMaison(D);
  if (!D) {
    o.innerHTML = brut('<div class="warn">Pas de trajet vers la maison à votre niveau depuis votre position.</div>');
    return;
  }
  o.innerHTML = heureLimiteHTML(D, true);
}
// L'essentiel du retour dans le titre de la carte « Rentrer à la maison », lisible même repliée
function resumeRetourMaison(D) {
  const el = $('#tdHomeSum');
  if (!el) return;
  if (!D) el.textContent = '';
  else if (D.free) el.textContent = '· à skis, sans remontée';
  else if (D.ski !== null)
    el.textContent = '· partir avant ' + heureTexte(D.ski) + (D.skiVent != null ? ' · 💨 vent' : '');
  else if (D.bus !== null) el.textContent = '· train violet avant ' + heureTexte(D.bus);
  else el.textContent = '· retour difficile';
}
export const changerDepartHeureLimite = v => (departHeureLimite = v); // pour les tests

export async function heureLimiteMaison() {
  const out = $('#tdDeadR'),
    sel = $('#tdFrom');
  if (!out || !sel || MA_POSITION) return;
  const G = await reseauOuNul();
  if (!$('#tdDeadR')) return;
  if (!G) {
    if (sel.value) reseauAbsent($('#tdDeadR'), heureLimiteMaison);
    return;
  }
  const src = noeudsDuLieu(G, sel.value, true),
    dst = noeudsDuLieu(G, 'home:');
  if (!src.length) {
    out.innerHTML = '';
    return;
  }
  if (src.some(s => dst.includes(s))) {
    out.innerHTML = brut('<p class="small">Le départ choisi est déjà à la maison.</p>');
    return;
  }
  const D = dernierDepart(G, src, dst, REGLAGES.lvl);
  resumeRetourMaison(D);
  if (!D) {
    out.innerHTML = brut('<div class="warn">Pas de trajet vers la maison à ce niveau depuis ce point.</div>');
    return;
  }
  out.innerHTML = heureLimiteHTML(D, false); // affichage commun avec le calcul depuis la position GPS
}
ecouter('heure-limite', heureLimiteMaison);
