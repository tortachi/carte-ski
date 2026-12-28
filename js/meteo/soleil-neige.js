// @ts-check
/*
 * Soleil et neige : ensoleillement des pistes (calques sun/), état probable de la neige de printemps,
 * curseur d'heure de la carte.
 */
import { CADRE_GEO, projeter } from '../base/constantes.js';
import { $, avertir, calqueCarte, carteSvg, heureTexte, html } from '../base/outils.js';
import { SAISON } from '../base/saison.js';
import { minutesMaintenant } from '../base/temps.js';
import { orientationTexte } from '../carte/relief.js';
import { changerHEURE_SOLEIL, changerImageSoleil3d, HEURE_SOLEIL, imageSoleil3d, parId, VUE_3D } from '../etat.js';
import { positionSoleil } from '../logique/soleil.js';
import { valeurMeteo } from './meteo.js';
/* ================= Soleil & neige ================= */
/** @typedef {import('../etat.js').Element} Element */
/** @typedef {'poudre'|'humide'|'nonregel'|'lourde'|'froide'|'regel'|'dure'|'decaille'|'moquette'} EtatNeige */
/** Neige probable : état, et note de 1 (mauvaise) à 3 (bonne). @typedef {{ k: EtatNeige, s: number }} Neige */
/** Part de soleil, de 0 à 1, sur la piste p à m minutes. @type {(p: Element, m: number) => number} */
const soleilSur = (p, m) => {
  const i = (m - 480) / 30;
  if (i < 0 || i > 20 || !p.sun) return 0;
  const a = Math.floor(i),
    b = Math.min(20, a + 1),
    f = i - a;
  return (+p.sun[a] * (1 - f) + +p.sun[b] * f) / 9;
};
/** @type {(m: number) => number} */
const nuagesA = m => {
  const v = valeurMeteo(1, 'cloud_cover', m);
  return v === null ? 0.15 : v / 100;
};
/** @type {(m: number) => number | null} */
const isotherme = m => {
  const v = valeurMeteo(1, 'freezing_level_height', m);
  return v === null ? null : v;
};
/** @type {(p: Element, m: number) => Neige} */
export function neigeDe(p, m) {
  if (!isFinite(m)) m = 1440;
  m = Math.min(m, 1440);
  const a = (p.alt - 2000) / 1000,
    groomed = p.c !== 'f' && p.c !== 'h' && p.g !== 'backcountry' && p.g !== 'mogul';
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
/** @type {Record<EtatNeige, string>} */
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
/** @type {(o: Neige) => string} */
export const couleurNeige = o => (o.s >= 3 ? '#2ecc71' : o.s >= 2 ? '#f1c40f' : '#e74c3c');
/** @type {(o: Neige) => string} */
const classeNeige = o => (o.s >= 3 ? 'sw-ok' : o.s >= 2 ? 'sw-mid' : 'sw-bad');
/** @type {(o: Neige) => string} */
export const etiquetteNeige = o => html`<span class="snow ${classeNeige(o)}">${NOM_NEIGE[o.k]}</span>`;
/** @type {(p: Element) => string} */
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
/** m : minutes depuis minuit. @type {(m: number) => void} */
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
  $('#sunB').setAttribute('aria-pressed', 'true');
  $('#banner').classList.remove('on');
  calqueCarte.querySelectorAll('.piste').forEach((/** @type {any} */ g) => {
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
  // le calque montre l'ombre au jour SAISON.calquesSoleil : hauteur du soleil ce jour-là
  const [, hauteur] = positionSoleil(SAISON.calquesSoleil, m);
  $('#sunTxt').textContent = `soleil à ${Math.round(hauteur)}° de hauteur`;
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
  $('#sunB').setAttribute('aria-pressed', 'false');
  calqueCarte.querySelectorAll('.piste .case').forEach((/** @type {any} */ c) => {
    c.style.stroke = '';
    c.style.strokeWidth = '';
  });
  if (VUE_3D) VUE_3D.paint();
}

let bandeauMasque = false; // un trajet était affiché en haut de la carte : son bandeau revient à la fermeture
// Ciel et neige : bouton des calques, curseur et fermeture (posés une fois par initialiserSoleilNeige(), appelée par js/main.js)
export function initialiserSoleilNeige() {
  const fermer = () => {
    masquerSoleil();
    if (bandeauMasque && $('#gRoute').innerHTML) $('#banner').classList.add('on');
    bandeauMasque = false;
  };
  $('#sunB').onclick = () => {
    $('#lay').classList.remove('on');
    $('#layBtn').focus({ preventScroll: true });
    if (HEURE_SOLEIL !== null) return fermer();
    // le guidage occupe la même place en haut de la carte
    if ($('#guide').classList.contains('on')) return avertir('Arrêtez d’abord le guidage pour voir le soleil');
    bandeauMasque = $('#banner').classList.contains('on');
    $('#rSteps').classList.remove('on');
    $('#bannerSt').textContent = 'Étapes';
    // la nuit, rien à voir : entre 9 h et 17 h, l'heure la plus proche de maintenant
    afficherSoleil(Math.min(Math.max(minutesMaintenant(), 540), 1020));
  };
  $('#sunR').addEventListener('input', (/** @type {any} */ e) => afficherSoleil(480 + 30 * +e.target.value));
  $('#sunX').onclick = fermer;
}
