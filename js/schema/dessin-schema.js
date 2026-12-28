// @ts-check
/*
 * Plan schématique : fabrication du dessin SVG (fond peint en image, pistes lissées, remontées en traits droits,
 * étiquettes). La projection et le choix des étiquettes sont dans js/logique/schema.js ; l'ouverture, le zoom
 * et les gestes dans vue-schema.js.
 */
import { CHEMINS } from '../base/chemins.js';
import { VILLAGES_CARTE } from '../base/constantes.js';
import { html } from '../base/outils.js';
import { milieuDe, ORDRE_COULEURS } from '../carte/geometrie.js';
import { altitudeEn } from '../carte/relief.js';
import { PISTES, POINTS, REMONTEES } from '../etat.js';
import { cheminLisse, projeterSchema, simplifier } from '../logique/schema.js';

const P = (/** @type {number} */ x, /** @type {number} */ y, z = altitudeEn(x, y)) => projeterSchema(x, y, z);
const f1 = (/** @type {number} */ v) => +v.toFixed(1);
// étiquette en pastille : texte posé en (x, y), à taille fixe à l'écran (mise à l'échelle par vue-schema.js)
/** @type {(x: number, y: number, t: string, cls: string, id?: string) => string} */
const pastille = (x, y, t, cls, id) =>
  html`<g class="se ${cls}" data-x="${f1(x)}" data-y="${f1(y)}" ${id ? html`data-id="${id}"` : ''}
    ><rect /><text text-anchor="middle" dy=".35em">${t}</text></g
  >`;
// nom d'un sommet et son altitude, sans cadre (texte sombre, halo blanc)
/** @type {(x: number, y: number, n: string, e: number | string) => string} */
const sommet = (x, y, n, e) =>
  html`<g class="se sk-pic" data-x="${f1(x)}" data-y="${f1(y)}"
    ><rect /><text text-anchor="middle" dy=".35em">${n} · ${e} m</text></g
  >`;
/**
 * Dessine le schéma dans svg ; renvoie les étiquettes (éléments et priorités) et le cadre du dessin.
 * @param {SVGSVGElement} svg
 * @param {{ cadre: { x: number, y: number, l: number, h: number } } | null} [fond] image du fond et sa place
 */
export function dessinerSchema(svg, fond = null) {
  const tous = [],
    chemins = [],
    pistes = [],
    lifts = [];
  /** Pastille et priorité. @type {{ html: string, pr: number }[]} */
  const etiquettes = [];
  // une seule étiquette par nom et couleur : sur le plus long tronçon
  const meilleur = new Map();
  for (const p of PISTES) {
    if (!p.n) continue;
    const k = p.n + '|' + p.c;
    if (!meilleur.has(k) || meilleur.get(k).L < p.L) meilleur.set(k, p);
  }
  for (const p of [...PISTES].sort((a, b) => ORDRE_COULEURS[a.c] - ORDRE_COULEURS[b.c])) {
    const traits = p.s.map((/** @type {number[]} */ s) => {
      const pts = [];
      for (let i = 0; i < s.length; i += 2) pts.push(P(s[i], s[i + 1]));
      tous.push(...pts);
      return cheminLisse(simplifier(pts, 1.2));
    });
    const d = traits.join('');
    pistes.push(
      html`<g class="sp p${p.c}" data-id="${p.id}"
        ><path class="sc-case" d="${d}" /><path class="sc-pz" d="${d}" /><path class="sc-hit" d="${d}"
      /></g>`
    );
    if (p.n && meilleur.get(p.n + '|' + p.c) === p) {
      const s = p.s.reduce((/** @type {number[]} */ a, /** @type {number[]} */ b) => (b.length > a.length ? b : a)),
        m = Math.floor(s.length / 4) * 2,
        [x, y] = P(s[m], s[m + 1]);
      etiquettes.push({ html: pastille(x, y, p.n, 'sk-' + p.c, p.id), pr: 100 + Math.min(60, p.L / 50) });
    }
  }
  for (const c of CHEMINS) {
    const traits = c.s.map(s => {
      const pts = [];
      for (let i = 0; i < s.length; i += 2) pts.push(P(s[i], s[i + 1]));
      return cheminLisse(simplifier(pts, 0.8));
    });
    const d = traits.join('');
    chemins.push(
      html`<g class="sc c-${c.t}" data-id="${c.id}"
        ><path class="sc-case" d="${d}" /><path class="sc-pz" d="${d}" /><path class="sc-hit" d="${d}"
      /></g>`
    );
    const [x, y] = P(...milieuDe(c.s));
    etiquettes.push({ html: pastille(x, y, c.n, 'sk-' + c.t, c.id), pr: 95 });
  }
  for (const l of REMONTEES) {
    if (l.hide || l.t === 'Tapis') continue;
    const s = l.s,
      a = P(s[0], s[1], l.bot),
      b = P(s[s.length - 2], s[s.length - 1], l.top);
    tous.push(a, b);
    // trois styles de tracé : téléski en pointillé, télécabine avec une cabine au milieu, télésiège plein
    const genre = l.t === 'Téléski' ? 't' : l.t === 'Télésiège' ? 's' : 'c';
    lifts.push(
      html`<g class="sl sl-${genre}" data-id="${l.id}"
        ><path class="sc-lf" d="M${f1(a[0])} ${f1(a[1])}L${f1(b[0])} ${f1(b[1])}" /><circle
          class="sc-gare"
          cx="${f1(a[0])}"
          cy="${f1(a[1])}"
          r="3"
        /><circle class="sc-gare h" cx="${f1(b[0])}" cy="${f1(b[1])}" r="3" /><path
          class="sc-hit"
          d="M${f1(a[0])} ${f1(a[1])}L${f1(b[0])} ${f1(b[1])}"
        />${genre === 'c' ? html`<circle class="sc-cab" cx="${f1((a[0] + b[0]) / 2)}" cy="${f1((a[1] + b[1]) / 2)}" r="2.6" />` : ''}</g
      >`
    );
    etiquettes.push({
      html: pastille((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, l.n, 'sk-l', l.id),
      pr: 60 + Math.min(30, l.L / 100)
    });
  }
  for (const [n, x, y] of VILLAGES_CARTE) {
    const [a, b] = P(x, y);
    etiquettes.push({ html: pastille(a, b + 14, n, 'sk-vil'), pr: 1000 });
  }
  // sommets nommés avec leur altitude, comme sur le plan officiel des pistes
  for (const o of POINTS) {
    if (o.t !== 'pic' || !o.n || !o.e) continue;
    const [a, b] = P(o.x, o.y, +o.e);
    etiquettes.push({ html: sommet(a, b, o.n, o.e), pr: 40 });
  }
  // le cadre : l'emprise du fond peint si elle est là, sinon autour des pistes et remontées
  const xs = tous.map(p => p[0]),
    ys = tous.map(p => p[1]),
    cadre = fond
      ? fond.cadre
      : {
          x: Math.min(...xs) - 60,
          y: Math.min(...ys) - 60,
          l: Math.max(...xs) - Math.min(...xs) + 120,
          h: Math.max(...ys) - Math.min(...ys) + 120
        };
  svg.setAttribute('viewBox', `${f1(cadre.x)} ${f1(cadre.y)} ${f1(cadre.l)} ${f1(cadre.h)}`);
  svg.innerHTML = html`${
      fond
        ? html`<image
            href="schema-fond.webp"
            x="${cadre.x}"
            y="${cadre.y}"
            width="${cadre.l}"
            height="${cadre.h}"
            preserveAspectRatio="none"
          />`
        : ''
    }
    <g id="schC">${chemins}</g>
    <g id="schP">${pistes}</g>
    <g id="schL">${lifts}</g>
    <g id="schMoi"></g>
    <g id="schE">${etiquettes.map(e => e.html)}</g>`;
  // taille de chaque pastille, mesurée une fois (elles gardent la même taille à l'écran quel que soit le zoom)
  const els = [...svg.querySelectorAll('#schE .se')];
  const et = els.map((g, i) => {
    const t = g.querySelector('text'),
      b = t.getBBox(),
      l = b.width + 12,
      h = 16,
      r = g.querySelector('rect');
    r.setAttribute('x', String(-l / 2));
    r.setAttribute('y', String(-h / 2));
    r.setAttribute('width', String(l));
    r.setAttribute('height', String(h));
    r.setAttribute('rx', '8');
    return {
      el: /** @type {SVGGElement} */ (g),
      x: +(/** @type {any} */ (g).dataset.x),
      y: +(/** @type {any} */ (g).dataset.y),
      l,
      h,
      pr: etiquettes[i].pr
    };
  });
  return { etiquettes: et, cadre };
}
