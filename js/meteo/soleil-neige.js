/*
 * Soleil et neige : ensoleillement des pistes (calques sun/), état probable de la neige de printemps,
 * carte « Où skier » et curseur d'heure de la carte.
 */
import { CADRE_GEO, projeter, RANG_COULEUR } from '../base/constantes.js';
import { signaler } from '../base/evenements.js';
import { $, brut, calqueCarte, carteSvg, enMinutes, heureTexte, html } from '../base/outils.js';
import { minutesMaintenant } from '../base/temps.js';
import { orientationTexte } from '../carte/relief.js';
import {
  changerHEURE_SOLEIL,
  changerImageSoleil3d,
  imageSoleil3d,
  JOURNEE,
  parId,
  PISTES,
  REGLAGES,
  VUE_3D
} from '../etat.js';
import { basDePiste, noeudsRetour, RESEAU } from '../trajet/calcul.js';
import { valeurMeteo } from './meteo.js';
/* ================= Soleil & neige ================= */
const soleilSur = (p, m) => {
  const i = (m - 480) / 30;
  if (i < 0 || i > 20 || !p.sun) return 0;
  const a = Math.floor(i),
    b = Math.min(20, a + 1),
    f = i - a;
  return (+p.sun[a] * (1 - f) + +p.sun[b] * f) / 9;
};
const nuagesA = m => {
  const v = valeurMeteo(1, 'cloud_cover', m);
  return v === null ? 0.15 : v / 100;
};
const isotherme = m => {
  const v = valeurMeteo(1, 'freezing_level_height', m);
  return v === null ? null : v;
};
export function neigeDe(p, m) {
  if (!isFinite(m)) m = 1440;
  m = Math.min(m, 1440);
  const a = (p.alt - 2000) / 1000,
    groomed = p.c !== 'f' && p.g !== 'backcountry' && p.g !== 'mogul';
  let S = 0;
  for (let t = 480; t < m; t += 30) S += soleilSur(p, t) * Math.min(30, m - t) * (1 - 0.75 * nuagesA(t));
  let sn = 0;
  for (let hh = 0; hh < 24; hh++) {
    const v = valeurMeteo(1, 'snowfall', hh * 60);
    if (v) sn += v;
  }
  const night = [0, 2, 4, 6].map(h => isotherme(h * 60)).filter(v => v !== null),
    flN = night.length ? Math.min(...night) : 2200,
    fl = isotherme(m) ?? 2400;
  const soft = 70 + 50 * a,
    rot = soft + 160 + 100 * a;
  if (sn >= 8) return S < soft ? { k: 'poudre', s: 3 } : { k: 'humide', s: 2 };
  if (flN > p.alt + 300) return m < 660 ? { k: 'nonregel', s: 2 } : { k: 'lourde', s: 1 };
  if (fl < p.alt - 400) return { k: 'froide', s: groomed ? 3 : 2 };
  if (m >= 930 && soleilSur(p, m) < 0.3 && S > soft) return { k: 'regel', s: 1 };
  if (S < soft * 0.5)
    return p.alt > 2800 && (p.asp < 60 || p.asp > 300) ? { k: 'froide', s: 2 } : { k: 'dure', s: groomed ? 2 : 1 };
  if (S < soft) return { k: 'decaille', s: 2 };
  if (S < rot) return { k: 'moquette', s: 3 };
  return { k: 'lourde', s: 1 };
}
const NOM_NEIGE = {
  poudre: 'Poudreuse',
  humide: 'Fraîche humide',
  nonregel: 'Pas regelée',
  lourde: 'Lourde / soupe',
  froide: 'Neige froide',
  regel: 'Se regèle',
  dure: 'Dure le matin',
  decaille: 'Ça décaille',
  moquette: 'Moquette idéale'
};
export const couleurNeige = o => (o.s >= 3 ? '#2ecc71' : o.s >= 2 ? '#f1c40f' : '#e74c3c');
const classeNeige = o => (o.s >= 3 ? 'sw-ok' : o.s >= 2 ? 'sw-mid' : 'sw-bad');
export const etiquetteNeige = o => html`<span class="snow ${classeNeige(o)}">${NOM_NEIGE[o.k]}</span>`;
export function ligneNeige(p) {
  if (!p.sun) return '';
  const m = Math.min(Math.max(minutesMaintenant(), 540), 1020);
  const o = neigeDe(p, m);
  const s = soleilSur(p, m);
  const first = [...p.sun].findIndex(c => +c >= 5),
    last = 20 - [...p.sun].reverse().findIndex(c => +c >= 5);
  return html`<p class="note">
    ${etiquetteNeige(o)} <small>(estimation)</small> à ${heureTexte(m)} · exposition ${orientationTexte(p.asp)} ·
    ${s > 0.5 ? 'au soleil' : "à l'ombre"}${first >= 0 ? html` · soleil de ${heureTexte(480 + first * 30)} à ${heureTexte(480 + last * 30)}` : " · à l'ombre presque toute la journée"}
  </p>`;
}
const pisteANiveau = p => p.n && (RANG_COULEUR[p.c] <= REGLAGES.lvl || (p.c === 'f' && REGLAGES.lvl >= 3)) && p.L > 400;
export function meilleuresPistes(m, n, excl) {
  const G = RESEAU,
    rs = G ? noeudsRetour(G, REGLAGES.lvl) : null;
  return PISTES.filter(p => pisteANiveau(p) && !(excl && excl.has(p.id)) && (!rs || rs[basDePiste(G, parId[p.id].i)]))
    .map(p => ({ p, o: neigeDe(p, m), s: soleilSur(p, m) }))
    .sort((a, b) => b.o.s - a.o.s || b.s - a.s || b.p.dz - a.p.dz)
    .slice(0, n);
}
/* ---- Carte « Où skier » : une heure au choix (maintenant par défaut), les meilleures pistes, le plan soleil ---- */
export let HEURE_CONDITIONS = null; // heure choisie en minutes ; null = maintenant (suit l'heure qui passe)
const heureConditionsParDefaut = () => Math.min(Math.max(minutesMaintenant(), 540), 1020);
export const minutesConditions = () => (HEURE_CONDITIONS === null ? heureConditionsParDefaut() : HEURE_CONDITIONS);
const ligneConditions = ({ p, o, s }, sunTxt) =>
  html`<div class="item">
    <button type="button" class="nm" data-act="cshow" data-id="${p.id}">
      <b><span class="k-${p.c} dot"></span>${p.n}</b
      ><small
        >${etiquetteNeige(o)}${sunTxt ? ' · ' + (s > 0.5 ? 'soleil' : 'ombre') : ''} · ${orientationTexte(p.asp)} ·
        ${p.alt} m · ${p.dz} m D-</small
      ></button
    ><button class="tg" aria-label="Ajouter à ma journée" data-act="dayrm" data-id="${p.id}">
      ${JOURNEE.list.includes(p.id) ? '✓' : '+'}
    </button>
  </div>`;
export function conditionsHTML() {
  const m = minutesConditions(),
    L = meilleuresPistes(m, 12),
    top = L.slice(0, 5),
    more = L.slice(5);
  const used = new Set();
  const plan = [
    [570, 'Début de matinée', 'Versants est : ils prennent le soleil en premier et décaillent vers 10 h.'],
    [690, 'Fin de matinée', 'Plein sud et altitude moyenne : la neige est à point.'],
    [810, "Début d'après-midi", 'Montez en altitude et visez les versants ouest et nord.'],
    [900, 'Fin de journée', "Évitez le bas des pistes exposées : neige lourde. Les versants à l'ombre regèlent vite."]
  ].map(([t, h, d]) => {
    const b = meilleuresPistes(t, 4, used);
    b.forEach(x => used.add(x.p.id));
    return html`<h4 class="sub">${heureTexte(t)} · ${h}</h4>
      <p class="m004 small">${d}</p>
      ${b.map(x => ligneConditions(x, false))}`;
  });
  return html`<div class="cthead">
      <label for="cT">À</label
      ><input
        type="time"
        id="cT"
        value="${heureTexte(m)}"
        step="900"
      />${HEURE_CONDITIONS !== null ? brut('<button class="mh40 btn ghost" data-tact="ctnow">Maintenant</button>') : ''}<button
        class="mh40 mlauto btn"
        data-tact="sun"
      >
        Voir sur la carte
      </button>
    </div>
    <p class="small m0">Pistes de votre niveau classées selon le soleil et la neige (estimation).</p>
    ${top.map(x => ligneConditions(x, true))}${
      more.length
        ? html`<details class="more" id="cMoreD">
            <summary>${more.length} autres pistes</summary>
            ${more.map(x => ligneConditions(x, true))}
          </details>`
        : ''
    }
    <details class="more" id="cPlanD">
      <summary>Plan soleil de la journée</summary>
      ${plan}
      <p class="small">
        Neige : estimation à partir de l'orientation, de l'altitude, des heures de soleil calculées sur le relief IGN
        pour fin mars et, si disponible, de la météo. C'est une aide, pas une observation : fiez-vous à ce que vous
        voyez sur place.
      </p>
    </details>`;
}
document.addEventListener('change', e => {
  if (!e.target || e.target.id !== 'cT') return;
  const m = enMinutes(e.target.value);
  if (m === null) return;
  HEURE_CONDITIONS = m === heureConditionsParDefaut() ? null : m;
  signaler('aujourdhui');
});
export function afficherSoleil(m) {
  m = Math.round((Math.min(Math.max(m, 480), 1080) - 480) / 30) * 30 + 480;
  changerHEURE_SOLEIL(m);
  const i = (m - 480) / 30;
  $('#sunR').value = i;
  $('#sunT').textContent = heureTexte(m);
  const f = `sun/o${heureTexte(m).replace(':', '')}.png`;
  const [x0, y0] = projeter(CADRE_GEO[0], CADRE_GEO[3]),
    [x1, y1] = projeter(CADRE_GEO[1], CADRE_GEO[2]);
  $('#gSun').innerHTML = html`<image
    href="${f}"
    x="${x0}"
    y="${y0}"
    width="${(x1 - x0).toFixed(1)}"
    height="${(y1 - y0).toFixed(1)}"
    preserveAspectRatio="none"
    class="nopt"
  />`;
  carteSvg.classList.add('sunmode');
  $('#sunbar').classList.add('on');
  $('#banner').classList.remove('on');
  calqueCarte.querySelectorAll('.piste').forEach(g => {
    const p = parId[g.dataset.id];
    const c = g.querySelector('.case');
    if (p && p.n && p.sun) {
      c.style.stroke = couleurNeige(neigeDe(p, m));
      c.style.strokeWidth = '10px';
    } else {
      c.style.stroke = '';
      c.style.strokeWidth = '';
    }
  });
  const sl = POSITIONS_SOLEIL[i];
  $('#sunTxt').textContent = sl ? `soleil à ${Math.round(sl[2])}° au-dessus de l'horizon` : '';
  changerImageSoleil3d(new Image());
  imageSoleil3d.onload = () => {
    if (VUE_3D) VUE_3D.paint();
  };
  imageSoleil3d.src = f;
}
export function masquerSoleil() {
  changerHEURE_SOLEIL(null);
  $('#gSun').innerHTML = '';
  carteSvg.classList.remove('sunmode');
  $('#sunbar').classList.remove('on');
  calqueCarte.querySelectorAll('.piste .case').forEach(c => {
    c.style.stroke = '';
    c.style.strokeWidth = '';
  });
  if (VUE_3D) VUE_3D.paint();
}
const POSITIONS_SOLEIL = [
  [480, 104.1, 14.8],
  [510, 109.9, 19.8],
  [540, 116.1, 24.7],
  [570, 122.8, 29.3],
  [600, 130, 33.5],
  [630, 138, 37.3],
  [660, 146.7, 40.5],
  [690, 156.1, 43.1],
  [720, 166.3, 44.8],
  [750, 176.9, 45.5],
  [780, 187.6, 45.4],
  [810, 198, 44.2],
  [840, 207.9, 42.1],
  [870, 217.1, 39.3],
  [900, 225.5, 35.9],
  [930, 233.2, 31.9],
  [960, 240.2, 27.5],
  [990, 246.6, 22.8],
  [1020, 252.7, 17.9],
  [1050, 258.4, 12.8],
  [1080, 263.9, 7.6]
];
$('#sunR').addEventListener('input', e => afficherSoleil(480 + 30 * +e.target.value));
$('#sunX').onclick = masquerSoleil;

// modifiées depuis d'autres fichiers (un import ne peut pas être réaffecté)
export const changerHEURE_CONDITIONS = v => (HEURE_CONDITIONS = v);
