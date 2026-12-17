/*
 * Vue 3D — Ce qui est dessiné sur le relief : fond IGN, pistes, remontées, étiquettes.
 * Appelé une fois par init3d (vue-3d.js) à l'ouverture : V contient ce que les morceaux précédents ont créé
 * (scène, caméra…), et reçoit ce que celui-ci partage avec les suivants.
 */
import { PT, VIL } from '../base/constantes.js';
import { $, svg, vp } from '../base/outils.js';
import { ORDER } from '../carte/geometrie.js';
import { ouvrirFiche } from '../carte/panneau.js';
import { XE, XW, ZN, ZS } from '../carte/relief.js';
import { byId, filt, LI, mine, PI, PO, sunImg3, SUNM, T3 } from '../etat.js';
import { snowCol, snowOf } from '../meteo/soleil-neige.js';
import { ROUTE } from '../trajet/trace.js';
import { flyOk, mode3, PEAKS3 } from './commun.js';
export function installerCalques(V) {
  const { T, TH, TW, cx, hAt, img, sc, sunLight, tex } = V;
  Object.assign(V, { layers, paint });
  V.SEL = null; // élément touché en 3D : { id } (piste, remontée) ou { x, z } (point du relief)
  const lg = new T.Group();
  LI.forEach(l => {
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
  const SW0 = 4096 / 2400 / (4096 / (XE - XW));
  const COL = { v: '#169b48', b: '#1f6fd1', r: '#d62828', n: '#111', f: '#333' };
  // dessine pistes, sélection, calque soleil et itinéraire sur une toile : V = { c, x0, z0, sx, sz } où
  // sx, sz = pixels par unité de carte et (x0, z0) le coin haut-gauche ; f = facteur d'épaisseur
  function layers(V, f) {
    const cx = V.c,
      px = x => (x - V.x0) * V.sx,
      pz = z => (z - V.z0) * V.sz,
      sw = SW0 * V.sx * f;
    const stroke = segs => {
      cx.beginPath();
      segs.forEach(s => {
        cx.moveTo(px(s[0]), pz(s[1]));
        for (let i = 2; i < s.length; i += 2) cx.lineTo(px(s[i]), pz(s[i + 1]));
      });
    };
    const hl = svg.classList.contains('hl');
    const on = new Set([...vp.querySelectorAll('.piste.on,.lift.on')].map(g => g.dataset.id));
    const rt = !!ROUTE;
    cx.lineCap = 'round';
    cx.lineJoin = 'round';
    for (const pass of [0, 1])
      for (const p of [...PI].sort((a, b) => ORDER[a.c] - ORDER[b.c])) {
        if (!filt[p.c]) continue;
        cx.globalAlpha = (hl && !on.has(p.id)) || rt ? 0.3 : 1;
        stroke(p.s);
        if (pass === 0) {
          cx.setLineDash([]);
          cx.strokeStyle = SUNM !== null ? snowCol(snowOf(p, SUNM)) : '#fff';
          cx.lineWidth = (SUNM !== null ? 10 : 7) * sw;
          cx.stroke();
        } else {
          cx.setLineDash(p.c === 'f' ? [6 * sw, 5 * sw] : []);
          cx.strokeStyle = COL[p.c];
          cx.lineWidth = (p.c === 'n' ? 4.5 : 4) * sw;
          cx.stroke();
        }
      }
    cx.setLineDash([]);
    cx.globalAlpha = 1;
    const sp = V.SEL && V.SEL.id && byId[V.SEL.id];
    if (sp && sp.k === 'p') {
      stroke(sp.s);
      cx.strokeStyle = '#ff8a00';
      cx.lineWidth = 13 * sw;
      cx.stroke();
      stroke(sp.s);
      cx.strokeStyle = COL[sp.c];
      cx.lineWidth = 5 * sw;
      cx.stroke();
    }
    if (SUNM !== null && sunImg3 && sunImg3.complete) {
      cx.globalAlpha = 1;
      cx.drawImage(sunImg3, px(XW), pz(ZN), (XE - XW) * V.sx, (ZS - ZN) * V.sz);
    }
    if (rt) {
      const segs = ROUTE.segs;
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
    cx.drawImage(T3 ? T3.img : img, 0, 0, TW, TH);
    layers({ c: cx, x0: XW, z0: ZN, sx: TW / (XE - XW), sz: TH / (ZS - ZN) }, 1);
    const hl = svg.classList.contains('hl'),
      on = new Set([...vp.querySelectorAll('.piste.on,.lift.on')].map(g => g.dataset.id));
    sunLight();
    V.detail(true);
    tex.needsUpdate = true;
    $('#fly3d').hidden = !flyOk();
    lg.visible = !!filt.l;
    // remontée touchée en orange, les autres en gris si une sélection est en cours, sinon selon le fond
    const liftColor = id => {
      if (V.SEL && V.SEL.id === id) return 0xff8a00;
      if (hl && !on.has(id)) return 0xbbbbbb;
      return mode3 === 'ortho' ? 0xffffff : 0x222222;
    };
    lg.children.forEach(o => o.material.color.set(liftColor(o.userData.id)));
    V.draw3();
  }
  const LB = [
    ...VIL.map(([n, x, z]) => ({ n, x, z, c: '' })),
    ...PO.filter(o => o.t === 'pic' && PEAKS3.includes(o.n)).map(o => ({
      n: o.n + (o.e ? ' ' + o.e : ''),
      x: o.x,
      z: o.y,
      c: 'pk'
    }))
  ];
  const pf = o =>
    o.t === 'resto' ? (o.vil ? 'rvil' : 'resto') : o.t === 'photo' || o.t === 'info' || o.t === 'vue' ? 'vue' : null;
  PO.filter(o => o.n && pf(o))
    .sort((a, b) => (a.vil ? 1 : 0) - (b.vil ? 1 : 0))
    .forEach(o => {
      const [c, t] = PT[o.t] || PT.vue;
      LB.push({ n: o.n, x: o.x, z: o.y, c: 'poi3', f: pf(o), col: o.vil ? '#b48cff' : c, ic: t, id: o.id });
    });
  mine.forEach(o => LB.push({ n: o.n, x: o.x, z: o.y, c: 'poi3', f: 'mine', col: '#c2185b', ic: '★', id: o.id }));
  LB.forEach(l => {
    l.v = new T.Vector3(l.x, hAt(l.x, l.z) + (l.c === 'poi3' ? 4 : 8), l.z);
    l.el = document.createElement('span');
    l.el.className = l.c;
    if (l.c === 'poi3') {
      l.el.style.background = l.col;
      l.el.textContent = l.ic;
      l.el.title = l.n;
      l.el.onclick = ev => {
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
