// @ts-check
/*
 * Météo et conseils pour demain.
 */
import { html } from '../base/outils.js';
import { demain } from '../base/temps.js';
import { ciel, libelleTemps, METEO, valeurMeteo } from '../meteo/meteo.js';
/* ================= Demain ================= */
// Demain (Bellevarde) : ciel, températures, neige, rafales et conseils ; affiché dans la carte Météo
export function meteoDemainHTML() {
  if (!METEO) return '';
  const d = demain(),
    v = (/** @type {import('../meteo/meteo.js').ValeurMeteo} */ k, /** @type {number} */ h) =>
      valeurMeteo(1, k, h * 60, d);
  if (v('temperature_2m', 9) === null) return '';
  let sn = 0,
    night = 0;
  for (let h = 0; h < 24; h++) {
    const s = v('snowfall', h) || 0;
    sn += s;
    if (h < 8) night += s;
  }
  for (let h = 18; h < 24; h++) night += valeurMeteo(1, 'snowfall', h * 60) || 0;
  const cl = [9, 10, 11, 12, 13, 14, 15, 16].map(h => v('cloud_cover', h)).filter(x => x !== null),
    cm = cl.reduce((a, b) => a + b, 0) / (cl.length || 1);
  const gm = Math.max(0, ...[9, 11, 13, 15].map(h => valeurMeteo(2, 'wind_gusts_10m', h * 60, d) || 0)),
    c13 = v('weather_code', 13);
  const sky = ciel(cm, ['Grand beau', 'Soleil et nuages', 'Plutôt nuageux', 'Couvert']);
  const tips = [];
  if (night >= 10)
    tips.push(
      `${Math.round(night)} cm de fraîche cette nuit : premières bennes pour la poudreuse, et les pistes damées seront parfaites.`
    );
  else if (cm < 25 && sn < 2)
    tips.push(
      // neige dure la nuit, molle au soleil : seulement si l'après-midi est au-dessus de zéro
      v('temperature_2m', 13) > 0
        ? 'Grand beau et doux : commencez par les versants est, la neige de printemps décaille vers 10 h.'
        : 'Grand beau et froid : la neige reste bonne toute la journée, idéal pour monter haut.'
    );
  if (gm >= 70) tips.push('Vent fort en altitude : le glacier risque de fermer, prévoyez une journée plus basse.');
  if (cm >= 85) tips.push('Jour blanc probable : restez près des arbres (La Daille, Le Fornet, Les Brévières).');
  return html`<div class="mt4 wx">
      <div><small>Ciel</small><b class="fs20">${sky}</b><small>${c13 === null ? '' : libelleTemps(c13)}</small></div>
      <div>
        <small>Bellevarde</small><b>${Math.round(v('temperature_2m', 9))}° / ${Math.round(v('temperature_2m', 13))}°</b
        ><small>9 h / 13 h</small>
      </div>
      <div><small>Neige 24 h</small><b>${Math.round(sn)} cm</b><small>rafales ${Math.round(gm)} km/h</small></div>
    </div>
    ${tips.map(t => html`<p class="ink m600 small">${t}</p>`)}`;
}
