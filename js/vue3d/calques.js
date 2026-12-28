// @ts-check
/*
 * Vue 3D — Ce qui est dessiné sur le relief : fond IGN, pistes, remontées, étiquettes.
 * Appelé une fois par monter3d (vue-3d.js) à l'ouverture : V contient ce que les morceaux précédents ont créé
 * (scène, caméra…), et reçoit ce que celui-ci partage avec les suivants.
 */
import { CHEMINS } from '../base/chemins.js';
import { TYPES_POINTS, VILLAGES_CARTE } from '../base/constantes.js';
import { $, calqueCarte, carteSvg } from '../base/outils.js';
import { ORDRE_COULEURS } from '../carte/geometrie.js';
import { ouvrirFiche } from '../carte/panneau.js';
import { X_EST, X_OUEST, Z_NORD, Z_SUD } from '../carte/relief.js';
import { filtres, HEURE_SOLEIL, imageSoleil3d, mesPoints, parId, PISTES, POINTS, REMONTEES, VUE_3D } from '../etat.js';
import { pistesFermees } from '../carte/etat-pistes.js';
import { couleurNeige, neigeDe } from '../meteo/soleil-neige.js';
import { TRAJET } from '../trajet/trace.js';
import { fond3d, SOMMETS_3D, survolPossible } from './commun.js';
/** @type {(V: import('./commun.js').Morceaux) => void} */
export function installerCalques(V) {
  const { T, TH, TW, cx, hAt, img, sc, sunLight, tex } = V;
  Object.assign(V, { layers, paint });
  V.SEL = null; // élément touché en 3D : { id } (piste, remontée) ou { x, z } (point du relief)
  const lg = new T.Group();
  REMONTEES.forEach(l => {
    if (l.t === 'Tapis' || l.hide) return;
    const s = l.s,
      n = s.length;
    const g = new T.BufferGeometry().setFromPoints([
      new T.Vector3(s[0], hAt(s[0], s[1]) + 2, s[1]),
      new T.Vector3(s[n - 2], hAt(s[n - 2], s[n - 1]) + 3, s[n - 1])
    ]);
    const ln = new T.Line(g, new T.LineBasicMaterial({ color: 0x222222 }));
    ln.userData.id = l.id;
    lg.add(ln);
  });
  sc.add(lg);
  // épaisseur des traits en unités de carte (les mêmes sur le fond général et sur la zone détaillée)
  const SW0 = 4096 / 2400 / (4096 / (X_EST - X_OUEST));
  /** @type {Record<string, string>} */
  const COL = {
    v: '#169b48',
    b: '#1f6fd1',
    r: '#d62828',
    n: '#111',
    f: '#555',
    h: '#8a5a2b',
    pied: '#c2307a',
    fond: '#0b7285'
  };
  // dessine pistes, sélection, calque soleil et itinéraire sur une toile : toile = { c, x0, z0, sx, sz } où
  // sx, sz = pixels par unité de carte et (x0, z0) le coin haut-gauche ; f = facteur d'épaisseur
  /** @type {(toile: { c: CanvasRenderingContext2D, x0: number, z0: number, sx: number, sz: number }, f: number) => void} */
  function layers(toile, f) {
    const cx = toile.c,
      px = (/** @type {number} */ x) => (x - toile.x0) * toile.sx,
      pz = (/** @type {number} */ z) => (z - toile.z0) * toile.sz,
      sw = SW0 * toile.sx * f;
    const stroke = (/** @type {number[][]} */ segs) => {
      cx.beginPath();
      segs.forEach(s => {
        cx.moveTo(px(s[0]), pz(s[1]));
        for (let i = 2; i < s.length; i += 2) cx.lineTo(px(s[i]), pz(s[i + 1]));
      });
    };
    const hl = carteSvg.classList.contains('hl');
    const on = new Set([...calqueCarte.querySelectorAll('.piste.on,.lift.on')].map(g => g.dataset.id));
    const rt = !!TRAJET;
    cx.lineCap = 'round';
    cx.lineJoin = 'round';
    for (const c of CHEMINS) {
      if (!filtres[c.t]) continue;
      cx.globalAlpha = hl || rt ? 0.3 : 1;
      for (const [couleur, large, tirets] of /** @type {[string, number, number[]][]} */ ([
        ['#fff', 6, []],
        [COL[c.t], 3.2, c.t === 'pied' ? [2 * sw, 6 * sw] : [9 * sw, 5 * sw]]
      ])) {
        stroke(c.s);
        cx.setLineDash(tirets);
        cx.strokeStyle = couleur;
        cx.lineWidth = large * sw;
        cx.stroke();
      }
    }
    for (const pass of [0, 1])
      for (const p of [...PISTES].sort((a, b) => ORDRE_COULEURS[a.c] - ORDRE_COULEURS[b.c])) {
        if (!filtres[p.c]) continue;
        cx.globalAlpha = (hl && !on.has(p.id)) || rt ? 0.3 : 1;
        stroke(p.s);
        if (pass === 0) {
          cx.setLineDash([]);
          cx.strokeStyle = HEURE_SOLEIL !== null ? couleurNeige(neigeDe(p, HEURE_SOLEIL)) : '#fff';
          cx.lineWidth = (HEURE_SOLEIL !== null ? 10 : 7) * sw;
          cx.stroke();
        } else {
          // « État des pistes » : sans remontée ouverte, en gris pointillé comme sur la carte
          const fermee = pistesFermees.has(p.id);
          if (fermee) cx.setLineDash([2 * sw, 7 * sw]);
          else cx.setLineDash(p.c === 'f' ? [6 * sw, 5 * sw] : p.c === 'h' ? [0.1 * sw, 5 * sw] : []);
          cx.strokeStyle = fermee ? '#7d878d' : COL[p.c];
          cx.lineWidth = (p.c === 'n' ? 4.5 : 4) * sw;
          cx.stroke();
        }
      }
    cx.setLineDash([]);
    cx.globalAlpha = 1;
    const sp = V.SEL && V.SEL.id && parId[V.SEL.id];
    if (sp && (sp.k === 'p' || sp.k === 'c')) {
      stroke(sp.s);
      cx.strokeStyle = '#ff8a00';
      cx.lineWidth = 13 * sw;
      cx.stroke();
      stroke(sp.s);
      cx.strokeStyle = COL[sp.k === 'c' ? sp.t : sp.c];
      cx.lineWidth = 5 * sw;
      cx.stroke();
    }
    if (HEURE_SOLEIL !== null && imageSoleil3d && imageSoleil3d.complete) {
      cx.globalAlpha = 1;
      cx.drawImage(imageSoleil3d, px(X_OUEST), pz(Z_NORD), (X_EST - X_OUEST) * toile.sx, (Z_SUD - Z_NORD) * toile.sz);
    }
    if (rt) {
      const segs = TRAJET.segs;
      stroke(segs);
      cx.strokeStyle = '#fff';
      cx.lineWidth = 11 * sw;
      cx.stroke();
      stroke(segs);
      cx.strokeStyle = '#ff8a00';
      cx.lineWidth = 7 * sw;
      cx.stroke();
    }
  }
  function paint() {
    cx.globalAlpha = 1;
    cx.drawImage(VUE_3D ? VUE_3D.img : img, 0, 0, TW, TH);
    layers({ c: cx, x0: X_OUEST, z0: Z_NORD, sx: TW / (X_EST - X_OUEST), sz: TH / (Z_SUD - Z_NORD) }, 1);
    const hl = carteSvg.classList.contains('hl'),
      on = new Set([...calqueCarte.querySelectorAll('.piste.on,.lift.on')].map(g => g.dataset.id));
    sunLight();
    V.detail(true);
    tex.needsUpdate = true;
    $('#fly3d').hidden = !survolPossible();
    lg.visible = !!filtres.l;
    // remontée touchée en orange, les autres en gris si une sélection est en cours, sinon selon le fond
    const liftColor = (/** @type {string} */ id) => {
      if (V.SEL && V.SEL.id === id) return 0xff8a00;
      if (hl && !on.has(id)) return 0xbbbbbb;
      return fond3d === 'ortho' ? 0xffffff : 0x222222;
    };
    lg.children.forEach((/** @type {any} */ o) => o.material.color.set(liftColor(o.userData.id)));
    V.draw3();
  }
  /** @type {any[]} */
  const LB = [
    // « Grande Motte » est déjà nommée à son sommet, avec l'altitude
    ...VILLAGES_CARTE.filter(([n]) => !SOMMETS_3D.includes(String(n))).map(([n, x, z]) => ({ n, x, z, c: '' })),
    ...POINTS.filter(o => o.t === 'pic' && SOMMETS_3D.includes(o.n)).map(o => ({
      n: o.n + (o.e ? ' ' + o.e : ''),
      x: o.x,
      z: o.y,
      c: 'pk'
    }))
  ];
  /** @typedef {import('../etat.js').Element} Element */
  /** @type {Record<string, string>} */
  const FILTRE_3D = {
    photo: 'vue',
    info: 'vue',
    vue: 'vue',
    sante: 'vil',
    loc: 'vil',
    com: 'vil',
    dab: 'vil',
    dae: 'vil',
    stat: 'vil',
    util: 'vil',
    park: 'park'
  };
  const pf = (/** @type {Element} */ o) => (o.t === 'resto' ? (o.vil ? 'rvil' : 'resto') : FILTRE_3D[o.t] || null),
    auVillage = (/** @type {Element} */ o) => Number(!!o.vil || pf(o) === 'vil');
  POINTS.filter(o => o.n && pf(o))
    .sort((a, b) => auVillage(a) - auVillage(b))
    .forEach(o => {
      const [c, t] = TYPES_POINTS[o.t] || TYPES_POINTS.vue;
      LB.push({ n: o.n, x: o.x, z: o.y, c: 'poi3', f: pf(o), col: o.vil ? '#b48cff' : c, ic: t, id: o.id });
    });
  mesPoints.forEach(o => LB.push({ n: o.n, x: o.x, z: o.y, c: 'poi3', f: 'mine', col: '#c2185b', ic: '★', id: o.id }));
  LB.forEach(l => {
    l.v = new T.Vector3(l.x, hAt(l.x, l.z) + (l.c === 'poi3' ? 4 : 8), l.z);
    l.el = document.createElement('span');
    l.el.className = l.c;
    if (l.c === 'poi3') {
      l.el.style.background = l.col;
      l.el.textContent = l.ic;
      l.el.title = l.n;
      l.el.onclick = (/** @type {Event} */ ev) => {
        ev.stopPropagation();
        LB.forEach(o => {
          if (o !== l && o.el.classList.contains('open')) {
            o.el.classList.remove('open');
            o.el.textContent = o.ic;
          }
        });
        l.el.classList.add('open');
        l.el.textContent = l.ic + ' ' + l.n;
        V.select(null);
        ouvrirFiche(l.id);
        V.draw3();
      };
    } else l.el.textContent = l.n;
    $('#lab3d').appendChild(l.el);
  });
  Object.assign(V, { LB, lg });
}
