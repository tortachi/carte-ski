// @ts-check
/*
 * Planning des 7 jours : quel secteur skier chaque jour selon la météo.
 */
import { signaler } from '../base/evenements.js';
import { $, brut, html, objet } from '../base/outils.js';
import { ecrire, lire } from '../base/stockage.js';
import { ajouterJours, aujourdhui } from '../base/temps.js';
import { forfaitHTML } from './forfait.js';
import { quandEcran } from '../ecrans/navigation.js';
import { SEJOUR } from '../etat.js';
import { ciel, METEO, valeurMeteo } from '../meteo/meteo.js';
/** @typedef {{ id: string, n: string, s: string, hi: number, fo: number, d: string }} Secteur */
/** Météo d'un jour : rafales (km/h), nuages (%), visibilité (m), neige de la nuit (cm), température, code. @typedef {{ gust: number, cloud: number, vis: number, night: number, t: number, code: number }} MeteoJour */
/** @typedef {{ S: Secteur, w: MeteoJour | null, manual: boolean }} JourPlanning */
/* ================= Planning des 7 jours ================= */
// Secteurs : hauteur (1 = très exposé au vent et au jour blanc), forêt (1 = skiable par mauvais temps), idée de journée associée
/** @type {Secteur[]} */
const SECTEURS = [
  {
    id: 'gm',
    n: 'Glacier de la Grande Motte',
    s: 'Tignes',
    hi: 1,
    fo: 0,
    d: 'le plus haut du domaine (3 456 m)'
  },
  {
    id: 'is',
    n: 'Iseran, Pissaillas et Fornet',
    s: "Val d'Isère",
    hi: 1,
    fo: 0.4,
    d: 'glacier du Pissaillas puis forêt du Fornet'
  },
  {
    id: 'gt',
    n: 'Grand tour Val ↔ Tignes',
    s: "Val d'Isère et Tignes",
    hi: 0.6,
    fo: 0.1,
    d: 'Bellevarde, La Daille, Tignes'
  },
  {
    id: 'bd',
    n: 'Bellevarde et La Daille',
    s: "Val d'Isère",
    hi: 0.5,
    fo: 0.5,
    d: 'Face, Coupe du Monde, mélèzes de La Daille'
  },
  {
    id: 'so',
    n: 'Solaise et Le Fornet',
    s: "Val d'Isère",
    hi: 0.5,
    fo: 0.6,
    d: 'plateau de Solaise et forêt du Fornet'
  },
  {
    id: 'br',
    n: 'Aiguille Percée et Les Brévières',
    s: 'Tignes',
    hi: 0.4,
    fo: 1,
    d: 'longues descentes dans les arbres vers Les Brévières'
  }
];
export function joursSejour() {
  const out = [];
  for (let d = SEJOUR.from; d <= SEJOUR.to && out.length < 366; d = ajouterJours(d, 1)) out.push(d);
  return out;
}
/** @type {(d: string) => MeteoJour | null} */
function meteoDuJour(d) {
  if (!METEO) return null;
  const v = (
    /** @type {number} */ i,
    /** @type {import('../meteo/meteo.js').ValeurMeteo} */ k,
    /** @type {number} */ h
  ) => valeurMeteo(i, k, h * 60, d);
  if (v(1, 'temperature_2m', 12) === null) return null;
  const H = [9, 10, 11, 12, 13, 14, 15, 16],
    avg = (/** @type {number[]} */ a) => a.reduce((x, y) => x + y, 0) / a.length;
  const pd = ajouterJours(d, -1);
  let night = 0;
  for (let h = 0; h < 8; h++) night += v(1, 'snowfall', h) || 0;
  for (let h = 18; h < 24; h++) night += valeurMeteo(1, 'snowfall', h * 60, pd) || 0;
  return {
    gust: Math.max(...H.map(h => v(2, 'wind_gusts_10m', h) || 0)),
    cloud: avg(H.map(h => v(1, 'cloud_cover', h) ?? 50)),
    vis: Math.min(...H.map(h => v(1, 'visibility', h) ?? 1e5)),
    night,
    t: v(1, 'temperature_2m', 12),
    code: v(1, 'weather_code', 12)
  };
}
/** @type {(S: Secteur, w: MeteoJour | null) => number} */
function noteSecteur(S, w) {
  if (!w) return 0;
  let s = 0;
  if (w.gust >= 80) s -= 6 * S.hi;
  else if (w.gust >= 60) s -= 3 * S.hi;
  const blanc = w.cloud >= 85 || w.vis < 2000;
  if (blanc) s += 3 * S.fo - 3 * S.hi * (1 - S.fo);
  if (w.cloud < 40 && w.gust < 45) s += 2 * S.hi;
  if (w.night >= 10) s += 1 + S.hi;
  return s;
}
/** @type {(S: Secteur, w: MeteoJour | null) => string} */
export function raisonSecteur(S, w) {
  if (!w) return 'Prévision pas encore disponible : proposition provisoire pour varier les secteurs.';
  const r = [];
  if (w.gust >= 60) {
    // aucun secteur n'est « à l'abri » : tous montent au-dessus de 2 500 m
    const conseil = S.fo >= 0.5 ? 'restez dans le bas, sous les arbres' : 'le haut et les liaisons risquent de fermer';
    r.push(`vent fort en altitude (rafales ${Math.round(w.gust)} km/h) : ${conseil}`);
  }
  if (w.cloud >= 85 || w.vis < 2000)
    r.push(S.fo >= 0.6 ? 'jour blanc probable : les arbres donnent du relief' : 'jour blanc probable');
  if (w.cloud < 40 && w.gust < 45) r.push('grand beau et calme : idéal pour monter haut');
  if (w.night >= 10) r.push(`${Math.round(w.night)} cm de fraîche la nuit`);
  return r.length ? r.join(' · ') : 'temps sans contrainte : on varie les secteurs';
}
/** @returns {Record<string, JourPlanning>} */
function preparerPlanning() {
  const days = joursSejour(),
    manual = objet(lire('tvi3.plan', {}));
  /** @type {Record<string, JourPlanning>} */
  const plan = {};
  /** @type {Record<string, number>} */
  const used = {};
  days.forEach(d => {
    if (SECTEURS.some(s => s.id === manual[d])) used[manual[d]] = (used[manual[d]] || 0) + 1;
  });
  let prev = '';
  days.forEach(d => {
    const w = meteoDuJour(d);
    let S = SECTEURS.find(s => s.id === manual[d]);
    if (!S) {
      let best = null,
        bs = -1e9;
      SECTEURS.forEach(s => {
        const sc =
          noteSecteur(s, w) - 2.5 * (used[s.id] || 0) - (prev === s.id ? 4 : 0) + (w ? 0 : -SECTEURS.indexOf(s) * 0.01);
        if (sc > bs) {
          bs = sc;
          best = s;
        }
      });
      S = best;
      used[S.id] = (used[S.id] || 0) + 1;
    }
    plan[d] = { S, w, manual: !!manual[d] };
    prev = S.id;
  });
  return plan;
}
/** @type {(w: MeteoJour | null) => string} */
function meteoCourte(w) {
  if (!w) return '';
  const sky = w.vis < 2000 ? 'jour blanc' : ciel(w.cloud, ['grand beau', 'soleil et nuages', 'nuageux', 'couvert']);
  return `${sky} · ${Math.round(w.t)}° à 2 800 m · rafales ${Math.round(w.gust)} km/h${w.night >= 3 ? ' · ' + Math.round(w.night) + ' cm la nuit' : ''}`;
}
export function afficherPlanning() {
  const o = $('#planOut');
  if (!o) return;
  if (SEJOUR.aSaisir) {
    o.innerHTML = brut(
      '<div class="vide"><b>Choisissez d’abord vos dates</b><p>Le planning propose un secteur par jour, selon la météo.</p><button class="btn" data-tact="readyset">Choisir mes dates</button></div>'
    );
    return;
  }
  const P = preparerPlanning(),
    t = aujourdhui();
  /** @type {(jour: [string, JourPlanning]) => any} */
  const carte = ([d, { S, w, manual }]) => {
    const lbl = new Date(d + 'T12:00').toLocaleDateString('fr-FR', {
      weekday: 'long',
      day: 'numeric',
      month: 'long'
    });
    const short = new Date(d + 'T12:00').toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric' });
    const past = d < t;
    return html`<div class="card plan${d === t ? ' today' : ''}${past ? ' past' : ''}">
      <div class="prow">
        <h4 class="pday">${short}${d === t ? brut("<small>aujourd'hui</small>") : ''}</h4>
        <select data-plan="${d}" aria-label="Secteur du ${lbl}">
          ${SECTEURS.map(s => html`<option value="${s.id}" ${s.id === S.id ? ' selected' : ''}>${s.n}</option>`)}
          <option value="">— automatique —</option>
        </select>
      </div>
      <p class="small pwhy">
        ${w ? html`<b>${meteoCourte(w)}</b><br />` : ''}${manual ? 'Votre choix. ' : w ? raisonSecteur(S, w) + ' ' : ''}${S.s}
        : ${S.d}.
      </p>
    </div>`;
  };
  const passes = Object.entries(P).filter(([d]) => d < t);
  const cov = Object.values(P).filter(x => x.w).length;
  o.innerHTML = html`<p class="small">
      Un secteur par jour, choisi selon la
      météo${cov ? html` (prévision pour ${cov} jour${cov > 1 ? 's' : ''} sur ${Object.keys(P).length}, tendance au-delà de 3 jours)` : ' : provisoire tant que la prévision ne couvre pas vos dates'}.
      Changez-le si vous préférez.
    </p>
    ${forfaitHTML(Object.entries(P).map(([d, { S }]) => [d, S.s]))}
    ${
      passes.length
        ? html`<details class="more" id="planPasses">
            <summary>Jours passés (${passes.length})</summary>
            ${passes.map(carte)}
          </details>`
        : ''
    }
    ${Object.entries(P)
      .filter(([d]) => d >= t)
      .map(carte)}`;
}
document.addEventListener('change', e => {
  const s = /** @type {any} */ (e.target).closest('[data-plan]');
  if (!s) return;
  const m = objet(lire('tvi3.plan', {}));
  if (s.value) m[s.dataset.plan] = s.value;
  else delete m[s.dataset.plan];
  ecrire('tvi3.plan', m);
  afficherPlanning();
  signaler('aujourdhui');
});
quandEcran('vMe', afficherPlanning);
