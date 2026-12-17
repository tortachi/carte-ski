/*
 * Planning des 7 jours : quel secteur skier chaque jour selon la météo.
 */
import { signaler } from '../base/evenements.js';
import { $, html, obj, raw, toast } from '../base/outils.js';
import { IT } from '../base/plan-officiel.js';
import { load, save } from '../base/stockage.js';
import { addDays, todayStr } from '../base/temps.js';
import { itMode, showIt } from '../ecrans/idees.js';
import { go, quandEcran } from '../ecrans/navigation.js';
import { ST, STAY } from '../etat.js';
import { ciel, WX, wxVal } from '../meteo/meteo.js';
/* ================= Planning des 7 jours ================= */
// Secteurs : hauteur (1 = très exposé au vent et au jour blanc), forêt (1 = skiable par mauvais temps), idée de journée associée
const SECT = [
  {
    id: 'gm',
    n: 'Glacier de la Grande Motte',
    s: 'Tignes',
    hi: 1,
    fo: 0,
    it: 'i3',
    d: 'le plus haut du domaine (3 456 m)'
  },
  {
    id: 'is',
    n: 'Iseran, Pissaillas et Fornet',
    s: "Val d'Isère",
    hi: 1,
    fo: 0.4,
    it: 'i5',
    d: 'glacier du Pissaillas puis forêt du Fornet'
  },
  {
    id: 'gt',
    n: 'Grand tour Val ↔ Tignes',
    s: "Val d'Isère et Tignes",
    hi: 0.6,
    fo: 0.1,
    it: 'i1',
    d: 'Bellevarde, La Daille, Tignes'
  },
  {
    id: 'bd',
    n: 'Bellevarde et La Daille',
    s: "Val d'Isère",
    hi: 0.5,
    fo: 0.5,
    it: null,
    d: 'Face, Coupe du Monde, mélèzes de La Daille'
  },
  {
    id: 'so',
    n: 'Solaise et Le Fornet',
    s: "Val d'Isère",
    hi: 0.5,
    fo: 0.6,
    it: null,
    d: 'plateau de Solaise et forêt du Fornet'
  },
  {
    id: 'br',
    n: 'Aiguille Percée et Les Brévières',
    s: 'Tignes',
    hi: 0.4,
    fo: 1,
    it: 'i4',
    d: 'longues descentes dans les arbres vers Les Brévières'
  }
];
export function stayDays() {
  const out = [];
  for (let d = STAY.from; d <= STAY.to && out.length < 366; d = addDays(d, 1)) out.push(d);
  return out;
}
function dayWx(d) {
  if (!WX) return null;
  const v = (i, k, h) => wxVal(i, k, h * 60, d);
  if (v(1, 'temperature_2m', 12) === null) return null;
  const H = [9, 10, 11, 12, 13, 14, 15, 16],
    avg = a => a.reduce((x, y) => x + y, 0) / a.length;
  const pd = addDays(d, -1);
  let night = 0;
  for (let h = 0; h < 8; h++) night += v(1, 'snowfall', h) || 0;
  for (let h = 18; h < 24; h++) night += wxVal(1, 'snowfall', h * 60, pd) || 0;
  return {
    gust: Math.max(...H.map(h => v(2, 'wind_gusts_10m', h) || 0)),
    cloud: avg(H.map(h => v(1, 'cloud_cover', h) ?? 50)),
    vis: Math.min(...H.map(h => v(1, 'visibility', h) ?? 1e5)),
    night,
    t: v(1, 'temperature_2m', 12),
    code: v(1, 'weather_code', 12)
  };
}
function secScore(S, w) {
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
export function secWhy(S, w) {
  if (!w) return 'Prévision pas encore disponible : proposition provisoire pour varier les secteurs.';
  const r = [];
  if (w.gust >= 60)
    r.push(
      S.hi >= 0.8
        ? `vent fort en altitude (rafales ${Math.round(w.gust)} km/h)`
        : `à l'abri du vent fort (rafales ${Math.round(w.gust)} km/h en haut)`
    );
  if (w.cloud >= 85 || w.vis < 2000)
    r.push(S.fo >= 0.6 ? 'jour blanc probable : les arbres donnent du relief' : 'jour blanc probable');
  if (w.cloud < 40 && w.gust < 45) r.push('grand beau et calme : idéal pour monter haut');
  if (w.night >= 10) r.push(`${Math.round(w.night)} cm de fraîche la nuit`);
  return r.length ? r.join(' · ') : 'temps sans contrainte : on varie les secteurs';
}
export function makePlan() {
  const days = stayDays(),
    manual = obj(load('tvi3.plan', {})),
    plan = {},
    used = {};
  days.forEach(d => {
    if (SECT.some(s => s.id === manual[d])) used[manual[d]] = (used[manual[d]] || 0) + 1;
  });
  let prev = null;
  days.forEach(d => {
    const w = dayWx(d);
    let S = SECT.find(s => s.id === manual[d]);
    if (!S) {
      let best = null,
        bs = -1e9;
      SECT.forEach(s => {
        const sc =
          secScore(s, w) - 2.5 * (used[s.id] || 0) - (prev === s.id ? 4 : 0) + (w ? 0 : -SECT.indexOf(s) * 0.01);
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
function wxShort(w) {
  if (!w) return '';
  const sky = w.vis < 2000 ? 'jour blanc' : ciel(w.cloud, ['grand beau', 'soleil et nuages', 'nuageux', 'couvert']);
  return `${sky} · ${Math.round(w.t)}° à 2 800 m · rafales ${Math.round(w.gust)} km/h${w.night >= 3 ? ' · ' + Math.round(w.night) + ' cm la nuit' : ''}`;
}
export function renderPlan() {
  const o = $('#planOut');
  if (!o) return;
  const P = makePlan(),
    t = todayStr();
  const cov = Object.values(P).filter(x => x.w).length;
  o.innerHTML = html`<p class="small">
      Un secteur par jour, choisi selon la
      météo${cov ? html` (prévision pour ${cov} jour${cov > 1 ? 's' : ''} sur ${Object.keys(P).length}, tendance au-delà de 3 jours)` : ' : provisoire tant que la prévision ne couvre pas vos dates'}.
      Changez-le si vous préférez.
    </p>
    ${Object.entries(P).map(([d, { S, w, manual }]) => {
      const lbl = new Date(d + 'T12:00').toLocaleDateString('fr-FR', {
        weekday: 'long',
        day: 'numeric',
        month: 'long'
      });
      const short = new Date(d + 'T12:00').toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric' });
      const past = d < t;
      return html`<div class="card plan${d === t ? ' today' : ''}${past ? ' past' : ''}">
        <div class="prow">
          <h4 class="pday">${short}${d === t ? raw("<small>aujourd'hui</small>") : ''}</h4>
          <select data-plan="${d}" aria-label="Secteur du ${lbl}">
            ${SECT.map(s => html`<option value="${s.id}" ${s.id === S.id ? ' selected' : ''}>${s.n}</option>`)}
            <option value="">— automatique —</option>
          </select>
        </div>
        <p class="small pwhy">
          ${w ? html`<b>${wxShort(w)}</b><br />` : ''}${manual ? 'Votre choix. ' : w ? secWhy(S, w) + ' ' : ''}${S.s} :
          ${S.d}.
        </p>
        ${past ? '' : html`<button class="lnk plnk" data-tact="planday" data-id="${S.id}">Préparer cette journée ›</button>`}
      </div>`;
    })}`;
}
document.addEventListener('change', e => {
  const s = e.target.closest('[data-plan]');
  if (!s) return;
  const m = obj(load('tvi3.plan', {}));
  if (s.value) m[s.dataset.plan] = s.value;
  else delete m[s.dataset.plan];
  save('tvi3.plan', m);
  renderPlan();
  signaler('aujourdhui');
});
export function planDay(id) {
  const S = SECT.find(s => s.id === id);
  if (!S) return;
  const t = S.it && IT.find(x => x.id === S.it);
  if (t && (t.lvl === 'r' || ST.lvl >= 3) && ST.lvl >= 2) {
    showIt(t.id);
    return;
  }
  go('vToday');
  itMode('J');
  toast('Secteur ' + S.n + ' : ajoutez-y des pistes, ou touchez Suggérer');
}
quandEcran('vMe', renderPlan);
