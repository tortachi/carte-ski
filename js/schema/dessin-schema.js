/*
 * Plan schématique : fabrication du dessin SVG (relief en lignes de crête, pistes lissées, remontées en traits
 * droits, étiquettes). La projection et le choix des étiquettes sont dans js/logique/schema.js ; l'ouverture,
 * le zoom et les gestes dans vue-schema.js.
 */
import { VILLAGES_CARTE } from '../base/constantes.js';
import { html } from '../base/outils.js';
import { ORDRE_COULEURS } from '../carte/geometrie.js';
import { altitudeEn, X_EST, X_OUEST, Z_NORD, Z_SUD } from '../carte/relief.js';
import { PISTES, POINTS, REMONTEES } from '../etat.js';
import { cheminLisse, projeterSchema, simplifier } from '../logique/schema.js';

const P = (x, y, z = altitudeEn(x, y)) => projeterSchema(x, y, z);
const f1 = v => +v.toFixed(1);
// lignes du relief : de la plus lointaine (sud, en haut) à la plus proche (nord)
const NX_RELIEF = 200,
  NY_RELIEF = 90;
// fond (eau, routes, forêts, neige) par rangée du relief : chaque case du fond est rangée après la ligne de
// crête qui la précède en avant-plan, pour que les crêtes plus proches la cachent
function fondParRangee(fond) {
  const parRangee = new Map(),
    dy = (Z_SUD - Z_NORD) / fond.ny,
    dyRelief = (Z_SUD - Z_NORD) / NY_RELIEF,
    cases = new Map();
  fond.rangees.forEach((runs, r) => {
    const yc = Z_NORD + dy * (r + 0.5),
      j = Math.min(NY_RELIEF, Math.floor((yc - Z_NORD) / dyRelief) + 1);
    for (let t = 0; t < runs.length; t += 3) {
      const cle = j + '|' + runs[t],
        x0 = X_OUEST + ((X_EST - X_OUEST) * runs[t + 1]) / fond.nx,
        x1 = X_OUEST + ((X_EST - X_OUEST) * (runs[t + 1] + runs[t + 2])) / fond.nx,
        [a, b, c, d] = [P(x0, yc - dy / 2), P(x1, yc - dy / 2), P(x1, yc + dy / 2), P(x0, yc + dy / 2)];
      cases.set(
        cle,
        (cases.get(cle) || '') +
          `M${f1(a[0])} ${f1(a[1])}L${f1(b[0])} ${f1(b[1])}L${f1(c[0])} ${f1(c[1])}L${f1(d[0])} ${f1(d[1])}Z`
      );
      if (!parRangee.has(j)) parRangee.set(j, []);
    }
  });
  for (const [cle, d] of cases) {
    const [j, c] = cle.split('|');
    parRangee.get(+j).push(html`<path class="sf sf-${c}" d="${d}" />`);
  }
  return parRangee;
}
// relief : une ligne de crête par rangée, de la plus lointaine à la plus proche ; chaque rangée cache ce qu'elle
// a derrière elle, comme sur un panorama peint
function relief(parRangee) {
  const out = [];
  for (let j = NY_RELIEF; j >= 0; j--) {
    const y = Z_NORD + ((Z_SUD - Z_NORD) * j) / NY_RELIEF,
      row = [];
    for (let i = 0; i <= NX_RELIEF; i++) row.push(P(X_OUEST + ((X_EST - X_OUEST) * i) / NX_RELIEF, y));
    const ligne = row.map(p => `${f1(p[0])} ${f1(p[1])}`).join('L'),
      bas = f1(Math.max(...row.map(p => p[1])) + 600);
    out.push(
      html`<path class="sc-fond" d="M${f1(row[0][0])} ${bas}L${ligne}L${f1(row[row.length - 1][0])} ${bas}Z" /><path
          class="sc-crete"
          d="M${ligne}"
        />`
    );
    out.push(...(parRangee.get(j) || []));
  }
  return out;
}
// étiquette en pastille : texte posé en (x, y), à taille fixe à l'écran (mise à l'échelle par vue-schema.js)
const pastille = (x, y, t, cls, id) =>
  html`<g class="se ${cls}" data-x="${f1(x)}" data-y="${f1(y)}" ${id ? html`data-id="${id}"` : ''}
    ><rect /><text text-anchor="middle" dy=".35em">${t}</text></g
  >`;
// nom d'un sommet et son altitude, sans cadre (texte sombre, halo blanc)
const sommet = (x, y, n, e) =>
  html`<g class="se sk-pic" data-x="${f1(x)}" data-y="${f1(y)}"
    ><rect /><text text-anchor="middle" dy=".35em">${n} · ${e} m</text></g
  >`;
/**
 * Dessine le schéma dans svg ; renvoie les étiquettes (éléments et priorités) et le cadre du dessin.
 * @param {SVGSVGElement} svg
 * @param {{ nx: number, ny: number, rangees: (string | number)[][] } | null} [fond] eau, routes, forêts, neige
 */
export function dessinerSchema(svg, fond = null) {
  const tous = [],
    pistes = [],
    lifts = [],
    etiquettes = [];
  // une seule étiquette par nom et couleur : sur le plus long tronçon
  const meilleur = new Map();
  for (const p of PISTES) {
    if (!p.n) continue;
    const k = p.n + '|' + p.c;
    if (!meilleur.has(k) || meilleur.get(k).L < p.L) meilleur.set(k, p);
  }
  for (const p of [...PISTES].sort((a, b) => ORDRE_COULEURS[a.c] - ORDRE_COULEURS[b.c])) {
    const traits = p.s.map(s => {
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
      const s = p.s.reduce((a, b) => (b.length > a.length ? b : a)),
        m = Math.floor(s.length / 4) * 2,
        [x, y] = P(s[m], s[m + 1]);
      etiquettes.push({ html: pastille(x, y, p.n, 'sk-' + p.c, p.id), pr: 100 + Math.min(60, p.L / 50) });
    }
  }
  for (const l of REMONTEES) {
    if (l.hide || l.t === 'Tapis') continue;
    const s = l.s,
      a = P(s[0], s[1], l.bot),
      b = P(s[s.length - 2], s[s.length - 1], l.top);
    tous.push(a, b);
    lifts.push(
      html`<g class="sl" data-id="${l.id}"
        ><path class="sc-lf" d="M${f1(a[0])} ${f1(a[1])}L${f1(b[0])} ${f1(b[1])}" /><circle
          class="sc-gare"
          cx="${f1(a[0])}"
          cy="${f1(a[1])}"
          r="3" /><circle class="sc-gare h" cx="${f1(b[0])}" cy="${f1(b[1])}" r="3" /><path
          class="sc-hit"
          d="M${f1(a[0])} ${f1(a[1])}L${f1(b[0])} ${f1(b[1])}"
      /></g>`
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
  const xs = tous.map(p => p[0]),
    ys = tous.map(p => p[1]),
    cadre = {
      x: Math.min(...xs) - 60,
      y: Math.min(...ys) - 60,
      l: Math.max(...xs) - Math.min(...xs) + 120,
      h: Math.max(...ys) - Math.min(...ys) + 120
    };
  svg.setAttribute('viewBox', `${f1(cadre.x)} ${f1(cadre.y)} ${f1(cadre.l)} ${f1(cadre.h)}`);
  svg.innerHTML = html`<defs
      ><linearGradient id="scCiel" x1="0" y1="0" x2="0" y2="1"
        ><stop offset="0" stop-color="#b9dcf3" /><stop offset="1" stop-color="#eef7fd" /></linearGradient
      ><linearGradient id="scNeige" x1="0" y1="0" x2="0" y2="1"
        ><stop offset="0" stop-color="#eef5f9" /><stop offset="1" stop-color="#b3c7d4" /></linearGradient
    ></defs>
    <rect class="sc-ciel" x="${f1(cadre.x)}" y="${f1(cadre.y)}" width="${f1(cadre.l)}" height="${f1(cadre.h)}" />
    <g>${relief(fond ? fondParRangee(fond) : new Map())}</g>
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
    return { el: g, x: +g.dataset.x, y: +g.dataset.y, l, h, pr: etiquettes[i].pr };
  });
  return { etiquettes: et, cadre };
}
