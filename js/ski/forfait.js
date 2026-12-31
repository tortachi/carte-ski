// @ts-check
/*
 * Quel forfait prendre : jours du planning passés dans la station où l'on dort, et jours où l'autre servira. Les prix ne
 * sont pas recopiés : ils changent, et se lisent sur les sites officiels.
 */
import { html } from '../base/outils.js';
import { REGLAGES } from '../etat.js';
/** @typedef {'val' | 'tignes'} Station */
const DANS_VAL = ['valdaille', 'val', 'aqua', 'daille', 'fornet'];
const NOM = { val: 'Val d’Isère', tignes: 'Tignes' };
/** @type {(s: string) => Station[]} */
const stationsDe = s => [
  ...(/val/i.test(s) ? [/** @type {const} */ ('val')] : []),
  ...(/tignes/i.test(s) ? [/** @type {const} */ ('tignes')] : [])
];
/** Jours où l'autre station sert, parmi [jour, stations du secteur]. @type {(jours: [string, string][], maison: string) => { chezSoi: Station, autre: Station, avec: string[], sans: string[] }} */
export function partagerJours(jours, maison) {
  const chezSoi = DANS_VAL.includes(maison) ? 'val' : 'tignes',
    autre = chezSoi === 'val' ? 'tignes' : 'val',
    sert = (/** @type {string} */ s) => stationsDe(s).includes(autre);
  return {
    chezSoi,
    autre,
    avec: jours.flatMap(([d, s]) => (sert(s) ? [d] : [])),
    sans: jours.flatMap(([d, s]) => (sert(s) ? [] : [d]))
  };
}
const court = (/** @type {string} */ d) =>
  new Date(d + 'T12:00').toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric' });
/** @type {(jours: [string, string][]) => any} */
export function forfaitHTML(jours) {
  if (!jours.length) return '';
  const { chezSoi, autre, avec, sans } = partagerJours(jours, REGLAGES.home),
    n = jours.length;
  return html`<details class="more" id="planForfait">
    <summary>Quel forfait : ${NOM[autre]} sert ${avec.length} jour${avec.length > 1 ? 's' : ''} sur ${n}</summary>
    <p>
      ${avec.length ? html`Jours à ${NOM[autre]} : <b>${avec.map(court).join(', ')}</b>.` : html`Aucun jour prévu à ${NOM[autre]}.`}
      ${sans.length ? html`Seulement à ${NOM[chezSoi]} : <b>${sans.map(court).join(', ')}</b>.` : ''}
    </p>
    <p>
      ${
        chezSoi === 'tignes' || !sans.length
          ? 'Le forfait Tignes – Val d’Isère couvre tous ces jours.'
          : 'Pour plusieurs jours de suite, le forfait vendu est Tignes – Val d’Isère. Celui de Val d’Isère seul existe pour quelques heures, une journée ou la saison : utile pour un jour isolé sans passer côté Tignes.'
      }
    </p>
    <p class="small">
      D’après le planning, que la météo peut changer. Offres lues le 31 décembre 2026 ; prix et conditions :
      <a href="https://www.valdisere.com/r/leaflet/forfaits-de-ski/" target="_blank" rel="noopener">Val d’Isère</a>,
      <a href="https://www.skipass-tignes.com/fr/forfaits-ski" target="_blank" rel="noopener">Tignes</a>.
    </p>
  </details>`;
}
