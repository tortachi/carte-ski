// @ts-check
/*
 * Trajet sur la carte : ligne orange, flèches, bandeau et liste des étapes.
 */
import { CSS_COULEUR, NOM_COULEUR } from '../base/constantes.js';
import { ecouter } from '../base/evenements.js';
import { $, carteSvg, distanceTexte, dureeTexte, heureTexte, html } from '../base/outils.js';
import { ajusterIcones, cadrer, unite, zoom } from '../carte/deplacement.js';
import { cheminSvg } from '../carte/geometrie.js';
import { afficherEcran } from '../ecrans/navigation.js';
import { REGLAGES, VUE_3D } from '../etat.js';
import { masquerSoleil } from '../meteo/soleil-neige.js';
import { traceNavette } from './navettes.js';
/** @typedef {import('./etapes.js').Etape} Etape */
/** @typedef {import('./etapes.js').Resume} Resume */
/** @typedef {import('./etapes.js').Reseau} Reseau */
/** @typedef {import('./etapes.js').Trajet} Trajet */
/** Tracé continu [x0, y0, x1, y1…] ; bus : navette ou train, dessiné en pointillés. @typedef {number[] & { bus?: boolean }} Segment */
/** Pastille posée sur la carte. @typedef {{ x: number, y: number, t: string, c?: string, tc?: string }} Marque */
/** Étape affichée : celle d'un trajet, ou celle d'un planning (heure h, précision sub). @typedef {Partial<Etape> & { h?: string, sub?: string }} EtapeVue */
/**
 * Trajet affiché sur la carte, avec son bandeau.
 * @typedef {object} VueTrajet
 * @property {string} title
 * @property {string} [sub]
 * @property {Segment[]} segs
 * @property {EtapeVue[]} steps
 * @property {boolean} [num] étapes numérotées, sur la carte et dans la liste
 * @property {Marque[]} [marks]
 */
/**
 * Dernier trajet calculé : réseau, résultat, résumé, arrivée, niveau maximal, à skis seulement.
 * @typedef {{ G: Reseau, R: Trajet, S: Resume, dst: number[], maxr: number, ski?: boolean }} TrajetCalcule
 */
/** @type {(L: { G: Reseau, R: Trajet }) => Segment[]} */
export function coordonneesTrajet(L) {
  const { G, R } = L;
  /** @type {Segment[]} */
  const segs = [];
  /** @type {Segment} */
  let cur = [];
  for (const j of R.path) {
    const a = G.fr[j],
      b = G.to[j];
    // navette et train : à part (pointillés), le long de la route en passant par les arrêts
    const bus = G.ty[j] === 4 || G.ty[j] === 6;
    if (cur.length && !!cur.bus !== bus) {
      segs.push(cur);
      cur = [];
    }
    if (!cur.length) {
      cur.push(G.X[2 * a], G.X[2 * a + 1]);
      cur.bus = bus;
    }
    if (bus) cur.push(...traceNavette(G, a, b).slice(2));
    else cur.push(G.X[2 * b], G.X[2 * b + 1]);
  }
  if (cur.length) segs.push(cur);
  // à pied jusqu'à l'arrêt, puis de l'arrêt à l'arrivée : en pointillés aussi
  const aPied = (/** @type {import('../logique/itineraire.js').Marche | null | undefined} */ m) =>
    m && m.sec >= 60 ? [/** @type {Segment} */ (Object.assign([...m.pts], { bus: true }))] : [];
  // (sauf en montagne, pour rejoindre une piste : la ligne droite n'est pas un chemin)
  const parPiste = R.path.length && [0, 5].includes(G.ty[R.path.find(j => G.ty[j] !== 2) ?? R.path[0]]);
  if (!parPiste) segs.unshift(...aPied(R.marche?.avant));
  segs.push(...aPied(R.marche?.apres));
  return segs;
}
/** @type {{ segs: Segment[], marks: Marque[] } | null} */
export let TRAJET = null;
/** @type {(segs: Segment[], marks?: Marque[]) => void} */
export function dessinerTrajet(segs, marks) {
  TRAJET = { segs, marks: marks || [] };
  const d = cheminSvg(segs.filter(s => !s.bus)),
    db = cheminSvg(segs.filter(s => s.bus));
  $('#gRoute').innerHTML = html`<path class="rt0" d="${d}" /><path
      class="rt1"
      d="${d}"
    />${db ? html`<path class="rtb0" d="${db}" /><path class="rtb" d="${db}" />` : ''}<g id="gArr"></g
    ><g id="gStep"></g>${(marks || []).map(
      m =>
        html`<g transform="translate(${m.x} ${m.y})"
          ><g class="ic"
            ><circle r="10" fill="${m.c || '#fff'}" stroke="#ff8a00" stroke-width="3" /><text
              class="num${m.tc === '#fff' ? ' w' : ''}"
              text-anchor="middle"
              y="4"
              >${m.t}</text
            ></g
          ></g
        >`
    )}`;
  ajusterIcones();
  dessinerFleches();
}
function dessinerFleches() {
  const g = $('#gArr');
  if (!g || !TRAJET || !carteSvg.clientWidth) return;
  const sp = Math.max(1, (70 * unite()) / zoom);
  const h = [];
  let na = 0;
  for (const s of TRAJET.segs) {
    let acc = sp * 0.5;
    for (let i = 2; i < s.length; i += 2) {
      const x0 = s[i - 2],
        y0 = s[i - 1],
        x1 = s[i],
        y1 = s[i + 1];
      const L = Math.hypot(x1 - x0, y1 - y0);
      if (!L) continue;
      let t = acc;
      while (t < L) {
        const x = x0 + ((x1 - x0) * t) / L,
          y = y0 + ((y1 - y0) * t) / L;
        if (++na > 1500) break;
        h.push(
          html`<g
            class="arr"
            transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${((Math.atan2(y1 - y0, x1 - x0) * 180) / Math.PI).toFixed(0)})"
            ><g class="ic"><path d="M-3.5-4.5L1.5 0L-3.5 4.5" /></g
          ></g>`
        );
        t += sp;
      }
      acc = t - L;
    }
  }
  g.innerHTML = html`${h}`;
  ajusterIcones();
}
/** @type {VueTrajet | null} */
export let VUE_TRAJET = null;
/** @type {(s: EtapeVue) => number} */
const distanceEtape = s => {
  const p = s.pts || [];
  let L = 0;
  for (let i = 2; i < p.length; i += 2) L += Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]);
  return L * 10;
};
// [couleur, texte, classe de couleur] de la pastille d'une étape
/** @type {(s: EtapeVue) => string[]} */
const iconeEtape = s => {
  if (s.kind === 'l') return ['var(--head)', s.up ? '↑' : '↓', 'bg-head'];
  if (s.kind === 'bus') return ['#6d8b74', 'Bus', 'bg-bus'];
  if (s.kind === 'w') return ['#6d8b74', '⟶', 'bg-bus'];
  if (s.kind === 'R') return ['#8a3ffc', 'R', 'bg-resto'];
  if (s.kind === 'H') return ['var(--head)', '⌂', 'bg-head'];
  return [CSS_COULEUR[s.c] || '#888', '', CSS_COULEUR[s.c] ? 'k-' + s.c : 'k-x'];
};
// petite ligne sous le nom d'une étape : couleur et longueur d'une piste, longueur d'une remontée, ou précision
/** @type {(s: EtapeVue, kmv: number) => any} */
const detailEtape = (s, kmv) => {
  if (s.kind === 'p' && s.c) return html`<small>${NOM_COULEUR[s.c]}${kmv ? ' · ' + distanceTexte(kmv) : ''}</small>`;
  if (s.kind === 'l' && kmv) return html`<small>${distanceTexte(kmv)}</small>`;
  if (s.sub) return html`<small>${s.sub}</small>`;
  return '';
};
/** @type {(o: VueTrajet) => void} */
export function afficherTrajet(o) {
  VUE_TRAJET = o;
  /** @type {Marque[]} */
  const marks = [...(o.marks || [])];
  if (o.num) {
    o.steps.forEach((s, i) => {
      if (!s.pts || s.pts.length < 2) return;
      const [c] = iconeEtape(s);
      marks.push({ x: s.pts[0], y: s.pts[1], t: String(i + 1), c: c.startsWith('var') ? '#0e4a5c' : c, tc: '#fff' });
    });
  }
  dessinerTrajet(o.segs, marks);
  carteSvg.classList.remove('hl');
  masquerSoleil && masquerSoleil();
  $('#bannerTxt').textContent = o.title;
  $('#bannerSub').textContent = o.sub || '';
  $('#banner').classList.add('on');
  $('#bannerSt').hidden = !o.steps.length;
  $('#bannerFly').hidden = !!REGLAGES.eco || !o.steps.some(s => s.pts && s.pts.length >= 4);
  $('#rSteps').innerHTML = html`<ol>
    ${o.steps.map((s, i) => {
      const [, t, cls] = iconeEtape(s);
      const kmv = s.kind === 'p' || s.kind === 'l' ? distanceEtape(s) : 0;
      const sec = s.sec || 0;
      return html`<li data-st="${i}" tabindex="0" role="button">
        <span class="n ${cls}">${o.num ? i + 1 : t || ''}</span><span>${s.lab}${detailEtape(s, kmv)}</span
        ><span class="t">${s.h ? s.h : sec ? Math.max(1, Math.round(sec / 60)) + ' min' : ''}</span>
      </li>`;
    })}
  </ol>`;
  $('#rSteps').classList.remove('on');
  $('#bannerSt').textContent = 'Étapes';
  afficherEcran('vMap');
  let a = 1e9,
    b = 1e9,
    c = -1e9,
    e = -1e9;
  o.segs.forEach(s => {
    for (let i = 0; i < s.length; i += 2) {
      a = Math.min(a, s[i]);
      c = Math.max(c, s[i]);
      b = Math.min(b, s[i + 1]);
      e = Math.max(e, s[i + 1]);
    }
  });
  cadrer(a, b, c, e);
  if (VUE_3D) VUE_3D.paint();
}
export function montrerTrajet() {
  if (!dernierTrajet) return;
  const { R, S } = dernierTrajet;
  const liftL = S.steps.filter(s => s.kind === 'l').reduce((a, s) => a + distanceEtape(s), 0);
  const pistes = `${distanceTexte(S.ski)} de pistes${liftL ? ' + ' + distanceTexte(liftL) + ' en remontée' : ''} · ${Math.round(S.desc)} m D-`,
    sansSki = S.steps.some(s => s.kind === 'bus') ? 'en navette et à pied' : 'à pied';
  afficherTrajet({
    title: `${$('#rFrom').selectedOptions[0]?.text || ''} → ${$('#rTo').selectedOptions[0]?.text || ''}`,
    sub: `${dureeTexte(R.t)} · arrivée ${heureTexte(R.dep + R.t / 60)} · ${S.ski || S.lifts ? pistes : sansSki}`,
    segs: coordonneesTrajet(dernierTrajet),
    steps: S.steps,
    num: true
  });
}
export function effacerTrajet() {
  $('#gRoute').innerHTML = '';
  TRAJET = null;
  VUE_TRAJET = null;
  $('#rSteps').classList.remove('on');
  if (VUE_3D) VUE_3D.paint();
}

// modifiées depuis d'autres fichiers (un import ne peut pas être réaffecté)
/** @type {(v: typeof TRAJET) => void} */
export const changerTRAJET = v => (TRAJET = v);
/** @type {(v: typeof VUE_TRAJET) => void} */
export const changerVUE_TRAJET = v => (VUE_TRAJET = v);
/** @type {TrajetCalcule | null} */
export let dernierTrajet = null;
/** @type {(v: typeof dernierTrajet) => void} */
export const changerDernierTrajet = v => (dernierTrajet = v);
ecouter('carte-bougee', dessinerFleches);
// Trajet sur la carte : bandeau des étapes (posé une fois par initialiserTrace(), appelée par js/main.js)
export function initialiserTrace() {
  $('#bannerSt').onclick = () => {
    const on = $('#rSteps').classList.toggle('on'),
      b = $('#banner');
    $('#bannerSt').textContent = on ? 'Masquer' : 'Étapes';
    // juste sous le bandeau, dont la hauteur dépend du texte et de la largeur de l'écran (mesurée après « Masquer », plus large)
    $('#rSteps').style.top = b.offsetTop + b.offsetHeight + 6 + 'px';
  };
  $('#rSteps').addEventListener('click', (/** @type {any} */ e) => {
    const li = e.target.closest('[data-st]');
    if (!li || !VUE_TRAJET) return;
    const s = VUE_TRAJET.steps[+li.dataset.st];
    if (!s.pts || s.pts.length < 2) return;
    $('#gStep').innerHTML = html`<path class="rtS" d="${cheminSvg([s.pts])}" />`;
    let a = 1e9,
      b = 1e9,
      c = -1e9,
      d = -1e9;
    for (let i = 0; i < s.pts.length; i += 2) {
      a = Math.min(a, s.pts[i]);
      c = Math.max(c, s.pts[i]);
      b = Math.min(b, s.pts[i + 1]);
      d = Math.max(d, s.pts[i + 1]);
    }
    const m = Math.max(c - a, d - b) * 0.25 + 15;
    cadrer(a - m, b - m, c + m, d + m);
    $('#rSteps').classList.remove('on');
    $('#bannerSt').textContent = 'Étapes';
  });
}
