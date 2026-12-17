/*
 * Idées de journées (itinéraires tout faits).
 */
import { CN } from '../base/constantes.js';
import { ecouter } from '../base/evenements.js';
import { $, html, key, showIn, svg, toast } from '../base/outils.js';
import { IT } from '../base/plan-officiel.js';
import { save } from '../base/stockage.js';
import { declutter } from '../carte/dessin.js';
import { DAY, done, PI, setPANEL, T3, TD_IT, WIDE } from '../etat.js';
import { optimizeDay } from '../meteo/journee-calcul.js';
import { renderDay } from '../meteo/journee.js';
import { routeNow } from '../trajet/resultat.js';
import { setROUTE, setROUTEV } from '../trajet/trace.js';
/* ================= Idées de journées ================= */
export const itP = t =>
  t.p
    // une piste notée noire peut être devenue naturide (noire non damée) avec le plan officiel
    .map(
      ([n, c]) =>
        PI.filter(p => p.n && key(p.n) === key(n) && (p.c === c || (c === 'n' && p.nat))).sort((a, b) => b.pL - a.pL)[0]
    )
    .filter(Boolean);
export function renderIt() {
  $('#itList').innerHTML = html`${IT.filter(t => t.id !== TD_IT).map(t => {
    const L = itP(t);
    return html`<div class="card">
      <h3><span class="lvl ${t.lvl}">${t.lvl === 'r' ? 'Rouge' : 'Noir'}</span>${t.n}</h3>
      <p>${t.d}</p>
      <ul class="itp">
        ${L.map(
          p =>
            html`<li>
              <span class="k-${p.c} dot"></span
              ><a class="inh" href="#" data-act="show" data-id="${p.id}"><b>${p.n}</b></a>
              <small>${CN[p.c]} · ${p.dz} m D-</small> ${done.has(p.id) ? '✓' : ''}
            </li>`
        )}
      </ul>
      <button class="btn ghost w100" data-act="it" data-id="${t.id}">Calculer cette journée</button>
    </div>`;
  })}`;
}
export function showIt(id) {
  const t = IT.find(x => x.id === id);
  if (!t) return;
  if (WIDE.matches) setPANEL('vToday');
  DAY.list = itP(t).map(p => p.id);
  save('tvi3.day', DAY);
  itMode('J');
  optimizeDay().then(() => {
    const b = $('#dShow');
    if (b) b.click();
  });
  $('#itIdeas').open = false;
  toast('Journée chargée dans « Ma journée »');
}
export function itMode(m) {
  const d = $(m === 'J' ? '#tdDay' : '#tdGo');
  d.open = true;
  if (m === 'J' && PI.length) {
    renderDay();
    renderIt();
  }
  if ($('#vToday').classList.contains('on')) requestAnimationFrame(() => showIn(d));
}
// « Ma journée » ouverte à la main : le planificateur se remplit à ce moment-là
$('#tdDay').addEventListener('toggle', () => {
  if ($('#tdDay').open && PI.length) {
    renderDay();
    renderIt();
  }
});
$('#bannerX').onclick = () => {
  svg.classList.remove('hl');
  $('#banner').classList.remove('on');
  $('#rSteps').classList.remove('on');
  $('#gRoute').innerHTML = '';
  setROUTE(null);
  setROUTEV(null);
  declutter();
  if (T3) T3.paint();
};
// « calculer le trajet » demandé depuis la carte ou l'alerte de retour : ouvrir la partie Trajet et calculer
ecouter('calculer-trajet', () => {
  itMode('A');
  routeNow();
});
