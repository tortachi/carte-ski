// @ts-check
/*
 * Carte 2D : dessin des pistes, remontées et points dans le SVG, tracés et repères.
 */
import { CHEMINS } from '../base/chemins.js';
import { CADRE_FOND, TYPES_POINTS, VILLAGES_CARTE } from '../base/constantes.js';
import { ecouter } from '../base/evenements.js';
import { $, calqueCarte, carteSvg, chevauche, html } from '../base/outils.js';
import {
  calqueDe,
  CARTE_HAUTEUR,
  CARTE_LARGEUR,
  CARTE_X,
  CARTE_Y,
  faites,
  filtres,
  mesPoints,
  parId,
  PISTES,
  POINTS,
  REMONTEES
} from '../etat.js';
import { ajusterIcones, zoom } from './deplacement.js';
import { cheminSvg, milieuDe, ORDRE_COULEURS } from './geometrie.js';
/** @typedef {import('../etat.js').Element} Element */
/** Nom écrit sur la carte : texte t, classes, priorité pr, zoom minimal mz, décalage dy ; el : son élément SVG. @typedef {{ x: number, y: number, t: string, cls: string, id?: string, pr: number, mz: number, dy: string, big?: number, el?: any }} Etiquette */
/** Rectangle à l'écran : gauche, haut, droite, bas. @typedef {number[]} Cadre */
/** @type {Etiquette[]} */
let ETIQUETTES = [];
// La couleur de la piste, écrite après son nom : un daltonien ne distingue pas une verte d'une rouge
/** @type {Record<string, string>} */
const LETTRES = { v: ' · V', b: ' · B', r: ' · R', n: ' · N' };
export function dessiner() {
  const ps = [...PISTES].sort((a, b) => (a.n ? 1 : 0) - (b.n ? 1 : 0) || ORDRE_COULEURS[a.c] - ORDRE_COULEURS[b.c]);
  const pist = ps.map(p => {
    const d = cheminSvg(p.s);
    return html`<g class="piste p${p.c}" data-id="${p.id}"
      ><path class="case" d="${d}" /><path class="pz" d="${d}" /><path class="hit" d="${d}"
    /></g>`;
  });
  const chemins = CHEMINS.map(c => {
    const d = cheminSvg(c.s);
    return html`<g class="chemin c-${c.t}" data-id="${c.id}"
      ><path class="case" d="${d}" /><path class="cz" d="${d}" /><path class="hit" d="${d}"
    /></g>`;
  });
  const lifts = REMONTEES.map(l => {
    if (l.hide) return '';
    const d = cheminSvg([l.s]);
    return html`<g class="lift" data-id="${l.id}"
      ><path class="lf${l.ap ? ' ap' : ''}" d="${d}" /><path class="hit" d="${d}"
    /></g>`;
  });
  ETIQUETTES = [];
  PISTES.filter(p => p.n).forEach(p => {
    const [x, y] = milieuDe(p.s);
    ETIQUETTES.push({
      x,
      y,
      t: p.n + (LETTRES[p.c] || ''),
      cls: 'lbl p' + p.c,
      id: p.id,
      pr: { n: 55, r: 50, f: 44, h: 40, b: 42, v: 38 }[p.c] + Math.min(10, p.L / 500),
      mz: p.L > 1500 || p.c === 'n' ? 2.2 : 4,
      dy: '-0.5em'
    });
  });
  CHEMINS.forEach(c => {
    const [x, y] = milieuDe(c.s);
    ETIQUETTES.push({ x, y, t: c.n, cls: 'lbl c-' + c.t, id: c.id, pr: 37, mz: 4, dy: '-0.5em' });
  });
  REMONTEES.filter(l => l.t !== 'Tapis' && !l.hide).forEach(l => {
    const [x, y] = milieuDe([l.s]);
    const big = ['Télécabine', 'Téléphérique', 'Funiculaire'].includes(l.t);
    ETIQUETTES.push({ x, y, t: l.n, cls: 'lbl lt lift', id: l.id, pr: big ? 60 : 35, mz: big ? 2.2 : 5, dy: '1.2em' });
  });
  POINTS.filter(
    o =>
      o.t === 'pic' &&
      o.n &&
      o.x > CARTE_X &&
      o.x < CARTE_X + CARTE_LARGEUR &&
      o.y > CARTE_Y &&
      o.y < CARTE_Y + CARTE_HAUTEUR
  ).forEach(o =>
    ETIQUETTES.push({ x: o.x, y: o.y, t: o.n + (o.e ? ' ' + o.e : ''), cls: 'lbl pk', pr: 20, mz: 4, dy: '1.4em' })
  );
  VILLAGES_CARTE.forEach(([t, x, y]) =>
    ETIQUETTES.push({ x, y, t, cls: 'lbl v', pr: 100, mz: 0, dy: '0.35em', big: 1 })
  );
  const lab = ETIQUETTES.map(
    (l, i) =>
      html`<text
        class="${l.cls} off"
        data-li="${i}"
        ${l.id && html` data-for="${l.id}"`}
        x="${l.x}"
        y="${l.y}"
        dy="${l.dy}"
        text-anchor="middle"
        >${l.t}</text
      >`
  );
  calqueCarte.innerHTML = html`<rect
      x="${CARTE_X - 3000}"
      y="${CARTE_Y - 3000}"
      width="${CARTE_LARGEUR + 6000}"
      height="${CARTE_HAUTEUR + 6000}"
      class="autour"
    />${dessousDuFond()}<g id="gBg"></g><g id="gSun"></g><g id="gCh">${chemins}</g><g id="gP">${pist}</g
    ><g id="gDone"></g><g id="gL">${lifts}</g><g id="gRoute"></g><g id="gLab">${lab}</g><g id="gPoi"></g
    ><g id="gTrk"></g><g id="gRevoir"></g><g id="gMe"></g>`;
  ETIQUETTES.forEach((l, i) => (l.el = calqueCarte.querySelector(`[data-li="${i}"]`)));
  dessinerPoints();
  dessinerFaites();
}
// Uni sous le fond de carte (un peu transparent), de la même taille que ses bords fondus
function dessousDuFond() {
  const [x, y, l, h] = CADRE_FOND;
  return html`<rect class="dessous" x="${x}" y="${y}" width="${l}" height="${h}" />`;
}
/** @type {(o: Element, cls: string) => string} */
function groupePoint(o, cls) {
  const [c, t] =
    o.t === 'serv'
      ? ['#0e4a5c', o.sv.includes('wc') ? 'WC' : o.sv.includes('sec') ? '+' : 'i']
      : o.t === 'resto' && o.vil
        ? ['var(--rvil)', 'R']
        : TYPES_POINTS[o.t] || TYPES_POINTS.vue;
  const pk = o.t === 'pic';
  return html`<g class="poi ${cls}" data-id="${o.id}" transform="translate(${o.x} ${o.y})"
    ><g class="ic"
      >${pk ? html`<path d="M0-7L7 5H-7Z" fill="${c}" stroke="var(--snow)" stroke-width="1.5" /><circle r="12" fill="transparent" />` : html`<circle r="${t.length > 1 ? 10 : 8.5}" fill="${c}" /><text text-anchor="middle" y="3.5">${t}</text>`}</g
    ></g
  >`;
}
export function dessinerPoints() {
  $('#gPoi').innerHTML = html`${POINTS.filter(
    o =>
      o.t !== 'pic' ||
      (o.n && o.x > CARTE_X && o.x < CARTE_X + CARTE_LARGEUR && o.y > CARTE_Y && o.y < CARTE_Y + CARTE_HAUTEUR)
  ).map(o => {
    let c = 'poi-' + o.t;
    if (o.t === 'serv') c += ' z3';
    else if (o.t === 'resto' && o.vil) c = 'poi-rvil z3';
    else if (o.t === 'banc' || o.t === 'abri' || o.t === 'pic') c += ' z3';
    else if (['pique', 'sante', 'loc', 'com', 'dab', 'dae', 'stat', 'util'].includes(o.t)) c += ' z3';
    return groupePoint(o, c);
  })}${mesPoints.map(o => groupePoint(o, 'poi-mine'))}`;
  ajusterIcones();
  desencombrer();
}
export function dessinerFaites() {
  $('#gDone').innerHTML =
    html`${PISTES.filter(p => faites.has(p.id)).map(p => html`<path class="dn" d="${cheminSvg(p.s)}" />`)}`;
}
// Carte vue de loin : une icône qui cacherait un nom de village ou une icône déjà gardée attend qu'on zoome. Les
// restaurants passent d'abord ; vos points perso sont toujours montrés.
const ZOOM_SERRE = 3.2;
/** @type {Record<string, string>} */
const FILTRE_ICONE = {
  'poi-resto': 'resto',
  'poi-vue': 'vue',
  'poi-photo': 'vue',
  'poi-info': 'vue',
  'poi-park': 'park'
};
/** m : passage de la carte à l’écran ; noms : cadres des noms de villages affichés. @type {(m: DOMMatrix, noms: Cadre[]) => void} */
function desserrerIcones(m, noms) {
  /** @type {number[][]} */
  const gardees = [];
  const icones = [...document.querySelectorAll('#gPoi .poi:not(.z3):not(.poi-mine)')].map(el => {
    const type = [...el.classList].find(c => FILTRE_ICONE[c]),
      t = /** @type {any} */ (el).transform.baseVal[0].matrix;
    return { el, type, x: m.a * t.e + m.c * t.f + m.e, y: m.b * t.e + m.d * t.f + m.f };
  });
  icones.sort((a, b) => Number(b.type === 'poi-resto') - Number(a.type === 'poi-resto'));
  for (const { el, type, x, y } of icones) {
    const visible = !type || !!filtres[FILTRE_ICONE[type]];
    const serre =
      zoom < ZOOM_SERRE &&
      visible &&
      (noms.some(b => chevauche([x - 7, y - 7, x + 7, y + 7], b)) ||
        gardees.some(g => Math.hypot(g[0] - x, g[1] - y) < 15));
    if (!serre && visible) gardees.push([x, y]);
    if (el.classList.contains('serre') !== serre) el.classList.toggle('serre', serre);
  }
}
export function desencombrer() {
  const m = calqueCarte.getScreenCTM();
  if (!m) return;
  /** @type {Cadre[]} */
  const noms = []; // noms de villages affichés
  const r = carteSvg.getBoundingClientRect();
  const hl = carteSvg.classList.contains('hl');
  /** @type {Cadre[]} */
  const placed = [];
  const order = ETIQUETTES.map((l, i) => i).sort((a, b) => ETIQUETTES[b].pr - ETIQUETTES[a].pr);
  for (const i of order) {
    const l = ETIQUETTES[i];
    let show = zoom >= l.mz && !(hl && l.id && !l.el.classList.contains('on'));
    if (show && l.id) {
      const f = calqueDe(parId[l.id] || {});
      if (f && !filtres[f]) show = false;
    }
    if (show) {
      const sx = m.a * l.x + m.c * l.y + m.e,
        sy = m.b * l.x + m.d * l.y + m.f;
      const fs = l.big ? 17 : 12;
      const w = l.t.length * fs * 0.52 + 6,
        h = fs * 1.25;
      const oy = l.dy === '-0.5em' ? -fs * 0.9 : l.dy === '0.35em' ? 0 : fs * 1.1;
      const bx = [sx - w / 2, sy + oy - h / 2, sx + w / 2, sy + oy + h / 2];
      if (bx[2] < r.left - 20 || bx[0] > r.right + 20 || bx[3] < r.top - 20 || bx[1] > r.bottom + 20) show = false;
      else if (placed.some(p => chevauche(bx, p))) show = false;
      else placed.push(bx);
      if (show && l.big) noms.push(bx);
    }
    if (l.el.classList.contains('off') === show) l.el.classList.toggle('off', !show);
  }
  desserrerIcones(m, noms);
}
// après un zoom ou un déplacement : masquer les étiquettes qui se chevauchent
ecouter('carte-bougee', desencombrer);
ecouter('mes-points', dessinerPoints);
