/*
 * Écran « Séjour » : carnet et défis, liste d'affaires, mode éco, et navigation entre les onglets.
 */
import { ecouter } from '../base/evenements.js';
import { $, barW, dur, html, key, km, raw, toast } from '../base/outils.js';
import { lireBrut } from '../base/stockage.js';
import { midOf } from '../carte/geometrie.js';
import { byId, done, DONEAT, PI } from '../etat.js';
import { trkLoad } from '../gps/suivi.js';
import { trkDays, trkStats } from '../gps/traces.js';
import { quandEcran } from './navigation.js';
/* ================= Carnet & défis ================= */
const sideOf = p => {
  const [x] = midOf(p.s);
  return x > 770 ? 'val' : 'tig';
};
export async function dayStats() {
  const days = {};
  Object.entries(DONEAT).forEach(([id, d]) => {
    const p = byId[id];
    if (!p) return;
    (days[d] = days[d] || { p: [], trk: null }).p.push(p);
  });
  for (const d of trkDays()) {
    (days[d] = days[d] || { p: [], trk: null }).trk = await trkStats(trkLoad(d));
    days[d].first = (trkLoad(d)[0] || [0])[0];
    days[d].last = (trkLoad(d).slice(-1)[0] || [0])[0];
  }
  // une piste découpée en tronçons de même nom compte une fois (après les journées GPS, qui peuvent n'avoir aucune piste cochée)
  Object.values(days).forEach(D => {
    const seen = new Set();
    D.u = D.p.filter(p => {
      const k2 = (p.n || p.id) + '|' + p.c;
      if (seen.has(k2)) return false;
      seen.add(k2);
      return true;
    });
  });
  return days;
}
export async function renderCarnet() {
  const days = await dayStats();
  const ks = Object.keys(days).sort();
  const tot = { n: 0, dz: 0, km: 0, vmax: 0 };
  let best = null;
  const rows = ks
    .map(d => {
      const D = days[d];
      const dz = D.p.reduce((a, p) => a + p.dz, 0);
      const dd = Math.max(dz, D.trk ? D.trk.desc : 0);
      tot.n += D.u.length;
      tot.dz += dd;
      tot.km += D.trk ? D.trk.dist : D.p.reduce((a, p) => a + p.L, 0);
      if (D.trk) tot.vmax = Math.max(tot.vmax, D.trk.vmax);
      if (!best || dd > best.dd) best = { d, dd };
      return html`<div class="pad10 card">
        <b>${new Date(d + 'T12:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}</b>
        <div class="small">
          ${D.u.length} piste${D.u.length > 1 ? 's' : ''} · ${(dd / 1000).toFixed(1).replace('.', ',')} km de
          dénivelé${D.trk ? html` · ${km(D.trk.dist)} parcourus · max ${Math.round(D.trk.vmax)} km/h${D.trk.dur ? ' · ' + dur(D.trk.dur) : ''}` : ''}
        </div>
        <div class="chips mt6">
          ${D.u
            .slice(0, 14)
            .map(
              p =>
                html`<button type="button" class="chipsm chip" data-act="show" data-id="${p.id}">
                  <i class="k-${p.c}"></i>${p.n || 'sans nom'}
                </button>`
            )}${D.u.length > 14 ? html`<span class="small">+${D.u.length - 14}</span>` : ''}
        </div>
        ${(D.trk && D.trk.dist > 0) || trkHas(d) ? html`<div class="row mt8"><button class="btn ghost sm" data-act="trkview" data-id="${d}">Voir la trace</button><button class="btn ghost sm" data-act="trkgpx" data-id="${d}">GPX</button><button class="btn ghost sm" data-act="trkdel" data-id="${d}" aria-label="Supprimer la trace">Supprimer la trace</button></div>` : ''}
      </div>`;
    })
    .reverse();
  // un seul bloc de chiffres pour tout le séjour, en haut de l'écran Séjour
  const dp = PI.filter(p => done.has(p.id) && p.n),
    dz = ks.length ? tot.dz : dp.reduce((s, p) => s + p.dz, 0); // pistes cochées sans date : on compte leur dénivelé
  $('#stats').innerHTML = html`<div class="stat">
      <b>${ks.length}</b><span>jour${ks.length > 1 ? 's' : ''} de ski</span>
    </div>
    <div class="stat">
      <b>${dp.length}</b><span>piste${dp.length > 1 ? 's' : ''} faite${dp.length > 1 ? 's' : ''}</span>
    </div>
    <div class="stat bg-n"><b>${(dz / 1000).toFixed(1).replace('.', ',')} km</b><span>de dénivelé</span></div>
    <div class="stat bg-r"><b>${tot.vmax ? Math.round(tot.vmax) : '—'}</b><span>km/h record</span></div>`;
  $('#carnet').innerHTML = ks.length
    ? html`${best ? html`<p class="small">Meilleure journée : ${new Date(best.d + 'T12:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric' })}, ${(best.dd / 1000).toFixed(1).replace('.', ',')} km de dénivelé.</p>` : ''}${rows}<button
          class="w100 mt4 btn acc"
          id="shareOpen"
        >
          Partager mon séjour
        </button>`
    : raw(
        '<p class="small">Cochez vos pistes ou enregistrez vos journées au GPS : le carnet se remplit tout seul.</p>'
      );
  // mêmes chiffres que les cases du haut de l'écran : avant, le bilan comptait aussi les tronçons sans nom
  // (done.size) et oubliait le dénivelé des pistes cochées sans date
  BILAN = () =>
    `Mon ski à Tignes – Val d'Isère : ${ks.length} jour${ks.length > 1 ? 's' : ''}, ${dp.length} piste${dp.length > 1 ? 's' : ''}, ${(dz / 1000).toFixed(1).replace('.', ',')} km de dénivelé${tot.vmax ? ', record ' + Math.round(tot.vmax) + ' km/h' : ''}. Badges : ${BADGES_OK.join(', ') || 'aucun'}.`;
  renderBadges(days);
}
export let BADGES_OK = [],
  BILAN = null;
const trkHas = d => lireBrut('tvi3.trk.' + d) !== null;
document.addEventListener('click', e => {
  if (e.target.closest('#shareOpen')) {
    $('#dlgShare').classList.add('on');
    return;
  }
  if (e.target.closest('#dlgShare button')) $('#dlgShare').classList.remove('on');
});
$('#shareBilan').onclick = async () => {
  if (!BILAN) return;
  const t = BILAN();
  try {
    if (navigator.share) {
      await navigator.share({ text: t });
      return;
    }
  } catch (e) {
    if (e.name === 'AbortError') return;
  }
  try {
    await navigator.clipboard.writeText(t);
    toast('Bilan copié');
  } catch (e) {
    toast(t);
  }
};
function renderBadges(days) {
  const has = n => PI.some(p => key(p.n) === n && done.has(p.id));
  const named = PI.filter(p => p.n);
  const dn = named.filter(p => done.has(p.id));
  const bl = s => named.filter(p => p.c === 'n' && sideOf(p) === s);
  const cnt = a => a.filter(p => done.has(p.id)).length;
  const dv = Object.values(days);
  const maxD = Math.max(
    0,
    ...dv.map(D =>
      Math.max(
        D.p.reduce((a, p) => a + p.dz, 0),
        D.trk ? D.trk.desc : 0
      )
    )
  );
  const vmax = Math.max(0, ...dv.map(D => (D.trk ? D.trk.vmax : 0)));
  const both = dv.some(D => D.p.some(p => sideOf(p) === 'val') && D.p.some(p => sideOf(p) === 'tig'));
  const early = dv.some(D => D.trk && D.first && D.first < 9 * 3600);
  const late = dv.some(D => D.trk && D.last >= 16.5 * 3600);
  const B = [
    ['La Face', 'Face de Bellevarde, piste olympique', has('face de bellevarde')],
    ['La Sache', 'La plus longue noire du domaine', has('sache')],
    ['La Leisse', 'Naturide du glacier', has('leisse')],
    ['La Forêt', 'Les bosses dans les arbres du Fornet', has('foret')],
    ['Glacier', 'Une piste qui part au-dessus de 3300 m', dn.some(p => p.top >= 3300)],
    ['Deux stations', "Tignes et Val d'Isère le même jour", both],
    ['Noires de Val', "Toutes les noires côté Val d'Isère", cnt(bl('val')), bl('val').length],
    ['Noires de Tignes', 'Toutes les noires côté Tignes', cnt(bl('tig')), bl('tig').length],
    ['20 rouges', '20 rouges différentes', Math.min(20, dn.filter(p => p.c === 'r').length), 20],
    ['50 pistes', '50 pistes différentes', Math.min(50, dn.length), 50],
    ['5 000 m', '5 000 m de dénivelé en une journée', Math.min(5000, Math.round(maxD)), 5000],
    ['80 km/h', 'Une pointe à 80 km/h (GPS)', Math.min(80, Math.round(vmax)), 80],
    ['Lève-tôt', 'Sur les skis avant 9 h (GPS)', early],
    ['Dernière benne', 'Encore sur les pistes à 16 h 30 (GPS)', late]
  ];
  BADGES_OK = [];
  $('#badges').innerHTML = html`${B.map(([n, d, v, max]) => {
    const ok = max ? v >= max : !!v;
    if (ok) BADGES_OK.push(n);
    return html`<div class="bdg ${ok ? 'ok' : ''}">
      <b>${ok ? '★ ' : ''}${n}</b><small>${d}</small>${
        max
          ? html`<div class="t"><i data-w="${Math.min(100, (v / max) * 100)}"></i></div>
              <small>${v} / ${max}</small>`
          : ''
      }
    </div>`;
  })}`;
  barW($('#badges'));
  $('#bdgN').textContent = `(${BADGES_OK.length}/${B.length})`;
}
quandEcran('vMe', renderCarnet);
ecouter('carnet', renderCarnet);
