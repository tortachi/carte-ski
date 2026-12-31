// @ts-check
/*
 * Froid ressenti, vent, soleil, neige récente et tenue conseillée : partie dépliable de la carte Météo.
 * Calculs dans js/logique/confort.js.
 */
import { heureTexte, html } from '../base/outils.js';
import { ajouterJours, aujourdhui } from '../base/temps.js';
import { directionVent, leverCoucher, ressenti, tenue, versantAbrite } from '../logique/confort.js';
import { POINTS_METEO, valeurMeteo } from './meteo.js';
const HEURES = [9, 10, 11, 12, 13, 14, 15, 16];
/** Neige tombée à Bellevarde ce jour-là, en cm ; null si la prévision ne remonte pas jusque-là. @type {(jour: string) => number | null} */
function neigeDu(jour) {
  const v = [...Array(24).keys()].map(h => valeurMeteo(1, 'snowfall', h * 60, jour)).filter(x => x !== null);
  return v.length ? v.reduce((a, b) => a + b, 0) : null;
}
/** Froid ressenti au point i, à m minutes. @type {(i: number, m: number) => number | null} */
function froid(i, m) {
  const T = valeurMeteo(i, 'temperature_2m', m),
    V = valeurMeteo(i, 'wind_speed_10m', m);
  return T === null || V === null ? null : Math.round(ressenti(T, V));
}
/** @type {(m: number) => string} */
export function confortHTML(m) {
  const froids = HEURES.map(h => froid(2, h * 60)).filter(x => x !== null);
  if (!froids.length) return '';
  const jour = aujourdhui(),
    uvs = HEURES.map(h => valeurMeteo(1, 'uv_index', h * 60)).filter(x => x !== null),
    uv = uvs.length ? Math.max(...uvs) : null,
    vent = valeurMeteo(2, 'wind_direction_10m', m),
    force = valeurMeteo(2, 'wind_speed_10m', m) ?? 0,
    { lever, coucher } = leverCoucher(jour),
    passes = [7, 6, 5, 4, 3, 2, 1].map(n => ({ j: ajouterJours(jour, -n), cm: neigeDu(ajouterJours(jour, -n)) })),
    connus = passes.filter(p => p.cm !== null),
    cumul = connus.reduce((a, p) => a + (p.cm ?? 0), 0);
  const nomJour = (/** @type {string} */ d) =>
    new Date(d + 'T12:00').toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric' });
  return html`<details class="more" id="wxConfort">
    <summary>Froid, vent, soleil et tenue</summary>
    <ul class="small temps-jour">
      ${POINTS_METEO.map((p, i) => {
        const f = froid(i, m);
        return f !== null && html`<li><span>Ressenti, ${p[0]}</span><b>${f}°</b></li>`;
      })}
      ${vent !== null && force >= 10 && html`<li><span>Vent ${directionVent(vent)} en altitude</span><b>${Math.round(force)} km/h</b></li>`}
      ${uv !== null && html`<li><span>Indice UV au plus fort</span><b>${Math.round(uv)}</b></li>`}
      <li><span>Lever et coucher du soleil</span><b>${heureTexte(lever)} · ${heureTexte(coucher)}</b></li>
    </ul>
    ${vent !== null && force >= 25 ? html`<p class="small">Versants ${versantAbrite(vent)} plutôt abrités du vent.</p>` : ''}
    <p class="small">
      Les montagnes cachent le soleil plus tôt ; il reste environ une demi-heure de clarté après le coucher.
    </p>
    <h4 class="sub">Quoi mettre</h4>
    ${tenue(Math.min(...froids), uv, neigeDu(jour) ?? 0).map(t => html`<p class="small">${t}</p>`)}
    ${
      connus.length
        ? html`<h4 class="sub">Neige des ${connus.length} derniers jours</h4>
            <p class="small">
              ${Math.round(cumul)} cm à
              Bellevarde${
                cumul >= 1
                  ? html` :
                    ${connus
                      .filter(p => (p.cm ?? 0) >= 1)
                      .map(p => `${nomJour(p.j)} ${Math.round(p.cm ?? 0)} cm`)
                      .join(', ')}`
                  : ''
              }.
              Estimation du modèle météo, pas une mesure de la station.
            </p>`
        : ''
    }
  </details>`;
}
