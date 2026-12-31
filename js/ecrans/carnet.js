// @ts-check
/*
 * Écran « Séjour » : carnet et défis, liste d'affaires, mode éco, et navigation entre les onglets.
 */
import { ecouter } from '../base/evenements.js';
import { $, brut, cle, distanceTexte, dureeTexte, html, largeurBarres, partager } from '../base/outils.js';
import { lireBrut } from '../base/stockage.js';
import { milieuDe } from '../carte/geometrie.js';
import { ALTITUDES } from '../carte/relief.js';
import { faites, FAITES_LE, parId, PISTES } from '../etat.js';
import { bilanDe, detailJournee } from '../gps/bilan-journee.js';
import { blocMotDuJour } from '../donnees/mot-du-jour.js';
import { lireTrace } from '../gps/suivi.js';
import { joursAvecTrace, statsTrace } from '../gps/traces.js';
import { quandEcran } from './navigation.js';
/* ================= Carnet & défis ================= */
/** @typedef {import('../etat.js').Element} Element */
/** Une journée : pistes cochées (u : sans les tronçons de même nom), chiffres de la trace GPS, première et dernière heure (secondes). @typedef {{ p: Element[], u?: Element[], trk: Awaited<ReturnType<typeof statsTrace>> | null, first?: number, last?: number }} Jour */
/** @type {(p: Element) => 'val' | 'tig'} */
const secteurDe = p => {
  const [x] = milieuDe(p.s);
  return x > 770 ? 'val' : 'tig';
};
/** @type {() => Promise<Record<string, Jour>>} */
export async function statsDesJours() {
  /** @type {Record<string, Jour>} */
  const days = {};
  Object.entries(FAITES_LE).forEach(([id, d]) => {
    const p = parId[id];
    if (!p) return;
    (days[d] = days[d] || { p: [], trk: null }).p.push(p);
  });
  for (const d of joursAvecTrace()) {
    (days[d] = days[d] || { p: [], trk: null }).trk = await statsTrace(lireTrace(d));
    days[d].first = (lireTrace(d)[0] || [0])[0];
    days[d].last = (lireTrace(d).slice(-1)[0] || [0])[0];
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
export async function afficherCarnet() {
  const days = await statsDesJours();
  const ks = Object.keys(days).sort();
  const tot = { n: 0, dz: 0, km: 0, vmax: 0 };
  /** @type {{ d: string, dd: number } | null} */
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
          dénivelé${D.trk ? html` · ${distanceTexte(D.trk.dist)} parcourus · max ${Math.round(D.trk.vmax)} km/h${D.trk.dur ? ' · ' + dureeTexte(D.trk.dur) : ''}` : ''}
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
        ${aUneTrace(d) ? detailJournee(d) : ''}${blocMotDuJour(d)}
        ${(D.trk && D.trk.dist > 0) || aUneTrace(d) ? html`<div class="row mt8"><button class="btn sm" data-act="trkfilm" data-id="${d}">Revoir la journée</button><button class="btn ghost sm" data-act="trkview" data-id="${d}">Voir la trace</button><button class="btn ghost sm" data-vitesse="${d}">Trace par vitesse</button><button class="btn ghost sm" data-act="trkgpx" data-id="${d}">GPX</button><button class="btn ghost sm" data-act="trkdel" data-id="${d}" aria-label="Supprimer la trace">Supprimer la trace</button></div>` : ''}
      </div>`;
    })
    .reverse();
  // un seul bloc de chiffres pour tout le séjour, en haut de l'écran Séjour
  const dp = PISTES.filter(p => faites.has(p.id) && p.n),
    dz = ks.length ? tot.dz : dp.reduce((s, p) => s + p.dz, 0); // pistes cochées sans date : on compte leur dénivelé
  // nouvel utilisateur : pas de zéros, une phrase qui dit ce qui apparaîtra
  $('#stats').innerHTML =
    !ks.length && !dp.length
      ? html`<p class="small">
          Vos chiffres apparaîtront ici après votre première journée de ski : jours, pistes faites, dénivelé et vitesse.
        </p>`
      : html`<div class="stat"><b>${ks.length}</b><span>jour${ks.length > 1 ? 's' : ''} de ski</span></div>
          <div class="stat">
            <b>${dp.length}</b><span>piste${dp.length > 1 ? 's' : ''} faite${dp.length > 1 ? 's' : ''}</span>
          </div>
          <div class="stat bg-n"><b>${(dz / 1000).toFixed(1).replace('.', ',')} km</b><span>de dénivelé</span></div>
          <div class="stat bg-r"><b>${tot.vmax ? Math.round(tot.vmax) : '—'}</b><span>km/h record</span></div>`;
  $('#carnet').innerHTML = ks.length
    ? html`${!ALTITUDES && ks.some(d => days[d].trk) ? html`<div class="warn">Relief pas encore chargé : dénivelé et vitesse de vos traces manquent. Rouvrez cet écran avec du réseau.</div>` : ''}${best ? html`<p class="small">Meilleure journée : ${new Date(best.d + 'T12:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric' })}, ${(best.dd / 1000).toFixed(1).replace('.', ',')} km de dénivelé.</p>` : ''}${rows.slice(0, 2)}${
          rows.length > 2
            ? html`<details class="more">
                <summary>Jours précédents (${rows.length - 2})</summary>
                ${rows.slice(2)}
              </details>`
            : ''
        }<button class="w100 mt4 btn acc" id="shareOpen">Partager mon séjour</button>`
    : brut(
        '<p class="small">Cochez vos pistes ou enregistrez vos journées au GPS : le carnet se remplit tout seul.</p>'
      );
  // mêmes chiffres que les cases du haut de l'écran : avant, le bilan comptait aussi les tronçons sans nom
  // (done.size) et oubliait le dénivelé des pistes cochées sans date
  BILAN_SEJOUR = () =>
    `Mon ski à Tignes – Val d'Isère : ${ks.length} jour${ks.length > 1 ? 's' : ''}, ${dp.length} piste${dp.length > 1 ? 's' : ''}, ${(dz / 1000).toFixed(1).replace('.', ',')} km de dénivelé${tot.vmax ? ', record ' + Math.round(tot.vmax) + ' km/h' : ''}. Badges : ${BADGES_OBTENUS.join(', ') || 'aucun'}.`;
  afficherBadges(days);
}
/** @type {string[]} */
export let BADGES_OBTENUS = [];
/** Texte à partager. @type {(() => string) | null} */
let BILAN_SEJOUR = null;
/** @type {(d: string) => boolean} */
const aUneTrace = d => lireBrut('tvi3.trk.' + d) !== null;
document.addEventListener('click', e => {
  if (/** @type {any} */ (e.target).closest('#shareOpen')) {
    $('#dlgShare').classList.add('on');
    return;
  }
  if (/** @type {any} */ (e.target).closest('#dlgShare button')) $('#dlgShare').classList.remove('on');
});
/** @type {(days: Record<string, Jour>) => void} */
function afficherBadges(days) {
  const has = (/** @type {string} */ n) => PISTES.some(p => cle(p.n) === n && faites.has(p.id));
  const named = PISTES.filter(p => p.n);
  const dn = named.filter(p => faites.has(p.id));
  const bl = (/** @type {string} */ s) => named.filter(p => p.c === 'n' && secteurDe(p) === s);
  const cnt = (/** @type {Element[]} */ a) => a.filter(p => faites.has(p.id)).length;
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
  const prises = new Set(Object.keys(days).flatMap(d => bilanDe(d)?.remontees ?? []));
  const both = dv.some(D => D.p.some(p => secteurDe(p) === 'val') && D.p.some(p => secteurDe(p) === 'tig'));
  const early = dv.some(D => D.trk && D.first && D.first < 9 * 3600);
  const late = dv.some(D => D.trk && D.last >= 16.5 * 3600);
  /** [nom, explication, obtenu ou nombre atteint, nombre à atteindre] @type {[string, string, boolean | number, number?][]} */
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
    ['10 000 m', '10 000 m de dénivelé en une journée', Math.min(10000, Math.round(maxD)), 10000],
    ['30 remontées', '30 remontées différentes (GPS)', Math.min(30, prises.size), 30],
    ['80 km/h', 'Une pointe à 80 km/h (GPS)', Math.min(80, Math.round(vmax)), 80],
    ['Lève-tôt', 'Sur les skis avant 9 h (GPS)', early],
    ['Dernière benne', 'Encore sur les pistes à 16 h 30 (GPS)', late]
  ];
  BADGES_OBTENUS = [];
  $('#badges').innerHTML = html`${B.map(([n, d, v, max]) => {
    const ok = max ? Number(v) >= max : !!v;
    if (ok) BADGES_OBTENUS.push(n);
    return html`<div class="bdg ${ok ? 'ok' : ''}">
      <b>${ok ? '★ ' : ''}${n}</b><small>${d}</small>${
        max
          ? html`<div class="t"><i data-w="${Math.min(100, (Number(v) / max) * 100)}"></i></div>
              <small>${v} / ${max}</small>`
          : ''
      }
    </div>`;
  })}`;
  largeurBarres($('#badges'));
  $('#bdgN').textContent = `(${BADGES_OBTENUS.length}/${B.length})`;
}
quandEcran('vMe', afficherCarnet);
ecouter('carnet', afficherCarnet);
// Carnet : partage du bilan (posé une fois par initialiserCarnet(), appelée par js/main.js)
export function initialiserCarnet() {
  $('#shareBilan').onclick = async () => {
    if (!BILAN_SEJOUR) return;
    await partager({ text: BILAN_SEJOUR() }, 'Bilan copié');
  };
}
