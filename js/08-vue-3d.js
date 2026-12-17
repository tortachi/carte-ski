/*
 * Vue 3D du domaine avec three.js (relief.png comme carte d'altitude, fond IGN plaqué dessus).
 * La 3D est créée à l'ouverture et entièrement libérée à la fermeture (close3d) : elle occupe plus de
 * 100 Mo, et sur iPhone une appli trop gourmande est rechargée par Safari, ce qui coupe le suivi GPS.
 */
import { $, HOSTED, drop, html, load, nowMin, parisTime, save, svg, toast, vp } from './01-outils.js';
import { BB, CN, KX, KY, PRJ, PT, VIL } from './02-constantes.js';
import { LI, ME, PI, PO, ST, SUNM, bgMode, byId, filt, mine, sunImg3 } from './04-etat.js';
import {
  HD,
  HDL,
  HL0,
  HLA,
  HX,
  HY,
  ORDER,
  PRJf,
  closeSheet,
  k,
  la2t,
  lo2t,
  openSheet,
  t2la,
  t2lo,
  tx,
  ty,
  wURL,
  zc
} from './05-carte.js';
import { ROUTE, ROUTEV, pickAt } from './06-trajet.js';
import { ASP, snowCol, snowOf, todayStr } from './09-meteo-soleil.js';
import { nearestPiste } from './10-gps.js';
/* ================= Vue 3D ================= */
const loadScript = u =>
  new Promise((ok, ko) => {
    const e = document.createElement('script');
    e.src = u;
    e.onload = ok;
    e.onerror = () => ko(new Error(u));
    document.head.appendChild(e);
  });
const loadImg = u =>
  new Promise((ok, ko) => {
    const i = new Image();
    i.onload = () => ok(i);
    i.onerror = () => ko(new Error(u));
    i.src = u;
  });
export const GW = 512,
  GH = 408,
  EX = 1.25;
export const [XW, ZN] = PRJ(BB[0], BB[3]),
  [XE, ZS] = PRJ(BB[1], BB[2]);
export let T3 = null,
  mode3 = null,
  T3P = null, // chargement en cours : un deuxième appui sur « 3D » attend le même chargement
  V3 = null; // position de la caméra gardée entre deux ouvertures
/* Qualité de la 3D sur téléphone : si l'appli s'est arrêtée net avec la 3D ouverte (mémoire saturée,
 * Safari recharge la page), Q3_RUN est resté posé : la 3D passe alors en version légère pour de bon. */
const Q3_KEY = 'tvi3.q3',
  Q3_RUN = 'tvi3.q3run';
if (load(Q3_RUN, 0)) {
  save(Q3_KEY, 'low');
  drop(Q3_RUN);
}
document.addEventListener('visibilitychange', () => {
  // en arrière-plan, iOS peut fermer l'appli sans que la 3D y soit pour quelque chose
  if (document.hidden) drop(Q3_RUN);
  else if (T3) save(Q3_RUN, 1);
});
// Position du soleil à Val d'Isère : [azimut depuis le nord vers l'est, hauteur], en degrés.
// d = jour « AAAA-MM-JJ », m = minutes depuis minuit, heure de Paris. Formules courtes (précision ≈ 1°).
function sunAzEl(d, m) {
  const R0 = Math.PI / 180,
    D = parisTime(d, m * 60) / 864e5 - 10957.5, // jours depuis le 1er janvier 2000 à midi
    g = (357.529 + 0.98560028 * D) * R0,
    L = (280.459 + 0.98564736 * D + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * R0,
    e = (23.439 - 0.00000036 * D) * R0,
    ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L)),
    dec = Math.asin(Math.sin(e) * Math.sin(L)),
    gmst = (((18.697374558 + 24.06570982441908 * D) % 24) + 24) % 24,
    H = (gmst * 15 + 6.95) * R0 - ra,
    la = 45.45 * R0;
  const el = Math.asin(Math.sin(la) * Math.sin(dec) + Math.cos(la) * Math.cos(dec) * Math.cos(H)),
    az = Math.atan2(-Math.sin(H), Math.tan(dec) * Math.cos(la) - Math.sin(la) * Math.cos(H));
  return [(((az / R0) % 360) + 360) % 360, el / R0];
}
const msg3 = t => {
  const m = $('#msg3d');
  m.textContent = t || '';
  m.style.display = t ? 'flex' : 'none';
};
const PEAKS3 = [
  'Grande Motte',
  'Rocher de Bellevarde',
  'La Tovière',
  "L'Aiguille Percée",
  'Pointe du Montet',
  'Tsanteleina',
  'Aiguille de la Grande Sassière',
  'Mont Pourri',
  'Dôme de la Sache',
  'Pointe de Fresse'
];
export async function loadHeights() {
  const im = await loadImg('relief.png');
  const c = document.createElement('canvas');
  c.width = GW;
  c.height = GH;
  const x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(im, 0, 0);
  const d = x.getImageData(0, 0, GW, GH).data;
  const H = new Uint16Array(GW * GH);
  for (let i = 0; i < H.length; i++) H[i] = (d[i * 4] << 8) | d[i * 4 + 1];
  return H;
}
export async function open3d() {
  $('#v3d').classList.add('on');
  closeSheet();
  $('#lay').classList.remove('on');
  if (!mode3) mode3 = bgMode === 'ortho' ? 'ortho' : 'plan';
  $('#bg3d').textContent = mode3 === 'plan' ? 'Fond : Plan IGN' : 'Fond : Photo';
  if (T3) {
    T3.paint();
    T3.size();
    return;
  }
  if (T3P) return T3P;
  T3P = (async () => {
    try {
      msg3('Chargement de la 3D…');
      if (typeof THREE === 'undefined') await loadScript('vendor/three.min.js');
      if (!THREE.OrbitControls) await loadScript('vendor/OrbitControls.js');
      msg3('Chargement du relief IGN…');
      const [H, img] = await Promise.all([loadHeights(), loadImg(`fond/${mode3}_3d.webp`)]);
      // fermée pendant le chargement : on ne crée rien
      if (!$('#v3d').classList.contains('on')) return msg3('');
      init3d(H, img);
      save(Q3_RUN, 1);
      msg3('');
      if (!load('tvi3.tip3d', 0)) {
        save('tvi3.tip3d', 1);
        toast('Touchez une piste, une remontée ou le relief pour sa fiche');
      }
    } catch (e) {
      msg3("La 3D n'a pas pu se charger sur cet appareil.");
    } finally {
      T3P = null;
    }
  })();
  return T3P;
}
// Fermeture de la 3D : tout est rendu au téléphone (mémoire graphique, image du fond, écouteurs)
export function close3d() {
  if (T3) {
    if (T3.pano_on) T3.panoOff();
    T3.dispose();
    T3 = null;
  }
  drop(Q3_RUN);
  closeSheet();
  $('#v3d').classList.remove('on');
}
export function init3d(H, img) {
  const T = THREE,
    cv = $('#c3d');
  // tous les écouteurs de la 3D sont retirés d'un coup à la fermeture (ac.abort())
  const ac = new AbortController(),
    on = (el, ev, f) => el.addEventListener(ev, f, { signal: ac.signal });
  const R = new T.WebGLRenderer({ canvas: cv, antialias: true });
  R.setPixelRatio(Math.min(devicePixelRatio, 2));
  const sc = new T.Scene();
  const dark = matchMedia('(prefers-color-scheme: dark)').matches && document.documentElement.dataset.theme !== 'light';
  // ciel en dégradé (bleu en haut, clair à l'horizon) ; le brouillard prend la couleur de l'horizon
  const hz = dark ? '#16303d' : '#dbe9f2',
    sky = document.createElement('canvas');
  sky.width = 2;
  sky.height = 256;
  {
    const g = sky.getContext('2d'),
      gr = g.createLinearGradient(0, 0, 0, 256);
    gr.addColorStop(0, dark ? '#05090d' : '#5f9fd0');
    gr.addColorStop(0.75, hz);
    gr.addColorStop(1, hz);
    g.fillStyle = gr;
    g.fillRect(0, 0, 2, 256);
  }
  sc.background = new T.CanvasTexture(sky);
  sc.fog = new T.Fog(new T.Color(hz), 2600, 5200);
  const cam = new T.PerspectiveCamera(45, 1, 2, 20000);
  const geo = new T.PlaneGeometry(XE - XW, ZS - ZN, GW - 1, GH - 1);
  geo.rotateX(-Math.PI / 2);
  geo.translate((XW + XE) / 2, 0, (ZN + ZS) / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setY(i, (H[i] / 100) * EX);
  geo.computeVertexNormals();
  // fond de 3072 px sur téléphone (environ 70 Mo avec sa copie) au lieu de 4096 : net sans trop de mémoire ;
  // si la 3D a fait planter l'appli la fois précédente (Q3_LOW), on revient à 2048 (environ 30 Mo)
  const phone = matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 700;
  const maxT = Math.min(phone ? (load(Q3_KEY, '') === 'low' ? 2048 : 3072) : 4096, R.capabilities.maxTextureSize);
  const TW = maxT,
    TH = Math.round((maxT * (ZS - ZN)) / (XE - XW));
  const tc = document.createElement('canvas');
  tc.width = TW;
  tc.height = TH;
  const cx = tc.getContext('2d');
  const tex = new T.CanvasTexture(tc);
  tex.anisotropy = R.capabilities.getMaxAnisotropy();
  sc.add(new T.Mesh(geo, new T.MeshLambertMaterial({ map: tex })));
  sc.add(new T.HemisphereLight(0xffffff, 0x8899aa, 0.75));
  const sun = new T.DirectionalLight(0xffffff, 0.55);
  sc.add(sun);
  // lumière placée comme le vrai soleil, à l'heure du calque soleil s'il est affiché, sinon maintenant
  function sunLight() {
    const m = SUNM !== null ? SUNM : Math.min(Math.max(nowMin(), 540), 1020),
      [az, el] = sunAzEl(todayStr(), m);
    const h = Math.max(el, 8) * (Math.PI / 180),
      a = az * (Math.PI / 180);
    sun.position.set(Math.sin(a) * Math.cos(h), Math.sin(h), -Math.cos(a) * Math.cos(h));
  }
  sunLight();
  const hAt = (x, z) => {
    const c = Math.max(0, Math.min(GW - 1.001, ((x - XW) / (XE - XW)) * (GW - 1))),
      r = Math.max(0, Math.min(GH - 1.001, ((z - ZN) / (ZS - ZN)) * (GH - 1)));
    const c0 = c | 0,
      r0 = r | 0,
      fc = c - c0,
      fr = r - r0,
      g = (a, b) => (H[b * GW + a] / 100) * EX;
    return (
      g(c0, r0) * (1 - fc) * (1 - fr) +
      g(c0 + 1, r0) * fc * (1 - fr) +
      g(c0, r0 + 1) * (1 - fc) * fr +
      g(c0 + 1, r0 + 1) * fc * fr
    );
  };
  let SEL = null; // élément touché en 3D : { id } (piste, remontée) ou { x, z } (point du relief)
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
    const sp = SEL && SEL.id && byId[SEL.id];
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
    return { hl, on }; // repris par paint() pour la couleur des câbles
  }
  function paint() {
    cx.globalAlpha = 1;
    cx.drawImage(T3 ? T3.img : img, 0, 0, TW, TH);
    const { hl, on } = layers({ c: cx, x0: XW, z0: ZN, sx: TW / (XE - XW), sz: TH / (ZS - ZN) }, 1);
    sunLight();
    detail(true);
    tex.needsUpdate = true;
    $('#fly3d').hidden = !flyOk();
    lg.visible = !!filt.l;
    lg.children.forEach(o =>
      o.material.color.set(
        SEL && SEL.id === o.userData.id
          ? 0xff8a00
          : hl && !on.has(o.userData.id)
            ? 0xbbbbbb
            : mode3 === 'ortho'
              ? 0xffffff
              : 0x222222
      )
    );
    draw3();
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
        select(null);
        openSheet(l.id);
        draw3();
      };
    } else l.el.textContent = l.n;
    $('#lab3d').appendChild(l.el);
  });
  const ctl = new T.OrbitControls(cam, cv);
  ctl.target.set(680, hAt(680, 760), 760);
  cam.position.set(860, 980, 2020);
  ctl.maxPolarAngle = Math.PI * 0.47;
  ctl.minDistance = 80;
  ctl.maxDistance = 4500;
  ctl.screenSpacePanning = false;
  if (V3) {
    ctl.target.fromArray(V3.t);
    cam.position.fromArray(V3.c);
  }
  ctl.update();
  const v = new T.Vector3();
  let qd = 0;
  function draw3() {
    if (qd) return;
    qd = requestAnimationFrame(() => {
      qd = 0;
      R.render(sc, cam);
      const w = cv.clientWidth,
        h = cv.clientHeight;
      const placed = [];
      const lbp = T3 && T3.lbP && T3.lbP();
      if (lbp) {
        lbp.forEach(l => {
          v.copy(l.v).project(cam);
          let ok = v.z < 1 && Math.abs(v.x) < 1.05 && v.y < 1.05 && v.y > -1;
          const sx = ((v.x + 1) / 2) * w,
            sy = ((1 - v.y) / 2) * h;
          if (ok) {
            const bw = l.el.textContent.length * 6.5 + 12,
              bx = [sx - bw / 2, sy - 20, sx + bw / 2, sy];
            if (placed.some(p => !(bx[2] < p[0] || bx[0] > p[2] || bx[3] < p[1] || bx[1] > p[3]))) ok = false;
            else placed.push(bx);
          }
          l.el.style.display = ok ? '' : 'none';
          if (ok) {
            l.el.style.left = sx.toFixed(1) + 'px';
            l.el.style.top = sy.toFixed(1) + 'px';
          }
        });
        return;
      }
      LB.forEach(l => {
        v.copy(l.v).project(cam);
        const d = cam.position.distanceTo(l.v);
        const isP = l.c === 'poi3';
        const op = isP && l.el.classList.contains('open');
        let ok =
          v.z < 1 &&
          Math.abs(v.x) < 1.1 &&
          Math.abs(v.y) < 1.1 &&
          (l.c === '' || (isP ? (op || d < 2800) && filt[l.f] && !svg.classList.contains('hl') : d < 2300));
        const sx = ((v.x + 1) / 2) * w,
          sy = ((1 - v.y) / 2) * h;
        if (ok) {
          const bw = isP && !op ? 24 : l.el.textContent.length * 7 + 12,
            bx = isP ? [sx - bw / 2, sy - 12, sx + bw / 2, sy + 12, 1] : [sx - bw / 2, sy - 20, sx + bw / 2, sy, 0];
          if (
            (isP && !op ? placed.filter(p => p[4]) : placed).some(
              p => !(bx[2] < p[0] || bx[0] > p[2] || bx[3] < p[1] || bx[1] > p[3])
            )
          )
            ok = false;
          else placed.push(bx);
        }
        l.el.style.display = ok ? '' : 'none';
        if (ok) {
          l.el.style.left = sx.toFixed(1) + 'px';
          l.el.style.top = sy.toFixed(1) + 'px';
        }
      });
    });
  }
  function size() {
    const w = cv.clientWidth,
      h = cv.clientHeight;
    if (!w || !h) return;
    R.setSize(w, h, false);
    cam.aspect = w / h;
    cam.updateProjectionMatrix();
    draw3();
  }
  ctl.addEventListener('change', draw3);
  const ro = new ResizeObserver(size);
  ro.observe(cv);
  on(cv, 'webglcontextlost', e => {
    e.preventDefault();
    save(Q3_KEY, 'low'); // mémoire graphique saturée : 3D plus légère à la prochaine ouverture
    msg3('3D en pause : revenez dans quelques secondes');
  });
  on(cv, 'webglcontextrestored', () => {
    msg3('');
    paint();
    size();
  });
  const meM = new T.Mesh(new T.SphereGeometry(7, 16, 12), new T.MeshBasicMaterial({ color: 0x1a73e8 }));
  meM.visible = false;
  sc.add(meM);
  // ----- panorama « Quel est ce sommet ? »
  let PANO = null;
  const FAR = [
    ['Mont Blanc', 6.8652, 45.8326, 4808],
    ['Grande Casse', 6.8274, 45.4047, 3855]
  ].map(([n, lo, la, e]) => {
    const [x, y] = PRJ(lo, la);
    return { n, x, y, e, far: 1 };
  });
  function panoSet() {
    const d = new T.Vector3(
      Math.sin(PANO.yaw) * Math.cos(PANO.pit),
      Math.sin(PANO.pit),
      -Math.cos(PANO.yaw) * Math.cos(PANO.pit)
    );
    cam.position.copy(PANO.eye);
    cam.lookAt(PANO.eye.clone().add(d));
    const deg = ((PANO.yaw * 180) / Math.PI + 360) % 360;
    $('#panoTxt').textContent = `${PANO.lbl} · regard vers ${ASP(deg)} (${Math.round(deg)}°)`;
    draw3();
  }
  function pano(x, y, lbl) {
    const z0 = hAt(x, y);
    PANO = { eye: new T.Vector3(x, z0 + 0.25 + (3 * EX) / 10, y), yaw: PANO ? PANO.yaw : 0, pit: 0, lbl };
    ctl.enabled = false;
    cam.fov = 55;
    cam.updateProjectionMatrix();
    // sommets visibles (ligne de vue sur le relief IGN)
    const pk = [...PO.filter(o => o.t === 'pic' && o.n && o.e).map(o => ({ n: o.n, x: o.x, y: o.y, e: +o.e })), ...FAR];
    const ez = PANO.eye.y;
    PANO.lb = pk
      .map(p => {
        const d = Math.hypot(p.x - x, p.y - y);
        if (d < 20) return null;
        const pz = (p.e / 10) * EX;
        let vis = true;
        if (!p.far) {
          const n = Math.ceil(d / 4);
          for (let i = 1; i < n - 2; i++) {
            const f = i / n;
            if (hAt(x + (p.x - x) * f, y + (p.y - y) * f) > ez + (pz - ez) * f + 1.5) {
              vis = false;
              break;
            }
          }
        } else {
          const drop = ((d * 10) ** 2 / (2 * 6371000) / 10) * EX;
          const ang = (pz - drop - ez) / d;
          const ux = (p.x - x) / d,
            uy = (p.y - y) / d;
          for (let t = 8; ; t += 4) {
            const qx = x + ux * t,
              qy = y + uy * t;
            if (qx < XW || qx > XE || qy < ZN || qy > ZS) break;
            if ((hAt(qx, qy) - ez) / t > ang) {
              vis = false;
              break;
            }
          }
        }
        if (!vis) return null;
        const el = document.createElement('span');
        el.className = p.far ? 'pk far' : 'pk';
        el.textContent = `${p.n} ${p.e} m · ${(d / 100).toFixed(1).replace('.', ',')} km`;
        $('#lab3d').appendChild(el);
        return { v: new T.Vector3(p.x, p.far ? ez + (pz - ez) * 0.02 + 20 : pz, p.y), el, d };
      })
      .filter(Boolean)
      .sort((a, b) => a.d - b.d);
    LB.forEach(l => (l.el.style.display = 'none'));
    $('#panobar').classList.add('on');
    panoSet();
  }
  function panoOff() {
    if (!PANO) return;
    PANO.lb.forEach(l => l.el.remove());
    PANO = null;
    ctl.enabled = true;
    cam.fov = 45;
    cam.updateProjectionMatrix();
    ctl.target.set(680, hAt(680, 760), 760);
    cam.position.set(860, 980, 2020);
    ctl.update();
    $('#panobar').classList.remove('on');
    window.removeEventListener('deviceorientation', onOri);
    draw3();
  }
  let pd = null;
  on(cv, 'pointerdown', e => {
    if (PANO) {
      pd = { x: e.clientX, y: e.clientY, yaw: PANO.yaw, pit: PANO.pit };
      cv.setPointerCapture(e.pointerId);
    }
  });
  on(cv, 'pointermove', e => {
    if (PANO && pd) {
      PANO.yaw = pd.yaw - (e.clientX - pd.x) * 0.004;
      PANO.pit = Math.max(-0.5, Math.min(0.5, pd.pit + (e.clientY - pd.y) * 0.003));
      panoSet();
    }
  });
  on(cv, 'pointerup', () => (pd = null));
  // ----- toucher la 3D : fiche de la piste, de la remontée ou du point du relief touché
  const selM = new T.Mesh(new T.SphereGeometry(6, 16, 12), new T.MeshBasicMaterial({ color: 0xff8a00 }));
  selM.visible = false;
  sc.add(selM);
  function select(s) {
    const was = SEL && SEL.id;
    SEL = s;
    selM.visible = !!(s && s.x !== undefined);
    if (selM.visible) selM.position.set(s.x, hAt(s.x, s.z) + 5, s.z);
    if (was || (s && s.id)) paint();
    else draw3();
  }
  // point du relief sous le doigt : on avance le long du rayon jusqu'à passer sous le terrain
  function groundAt(px, py) {
    const r = cv.getBoundingClientRect();
    const d = new T.Vector3(((px - r.left) / r.width) * 2 - 1, -((py - r.top) / r.height) * 2 + 1, 0.5)
      .unproject(cam)
      .sub(cam.position)
      .normalize();
    const o = cam.position,
      at = t => [o.x + d.x * t, o.y + d.y * t, o.z + d.z * t],
      under = t => {
        const [x, y, z] = at(t);
        return x >= XW && x <= XE && z >= ZN && z <= ZS && y <= hAt(x, z);
      };
    let a = 0;
    for (let t = 2; t < 12000; t += t < 600 ? 2 : 6) {
      if (under(t)) {
        let b = t;
        for (let i = 0; i < 12; i++) {
          const m = (a + b) / 2;
          if (under(m)) b = m;
          else a = m;
        }
        const [x, , z] = at(b);
        return { x, z, t: b };
      }
      a = t;
    }
    return null;
  }
  const segD = (px, py, ax, ay, bx, by) => {
    const dx = bx - ax,
      dy = by - ay,
      L = dx * dx + dy * dy;
    const u = L ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / L)) : 0;
    return Math.hypot(ax + u * dx - px, ay + u * dy - py);
  };
  const scr = p => {
    v.copy(p).project(cam);
    return [((v.x + 1) / 2) * cv.clientWidth, ((1 - v.y) / 2) * cv.clientHeight, v.z < 1];
  };
  // piste ou remontée la plus proche du doigt, en pixels à l'écran (au plus 22 px)
  function pickFeat(px, py, g) {
    const r = cv.getBoundingClientRect(),
      sx = px - r.left,
      sy = py - r.top;
    let best = null,
      bd = 22;
    if (g) {
      const upp = (2 * g.t * Math.tan((cam.fov * Math.PI) / 360)) / (cv.clientHeight || 1);
      PI.forEach(p => {
        if (!filt[p.c]) return;
        p.s.forEach(s => {
          for (let i = 2; i < s.length; i += 2) {
            const d = segD(g.x, g.z, s[i - 2], s[i - 1], s[i], s[i + 1]) / upp;
            if (d < bd) {
              bd = d;
              best = p.id;
            }
          }
        });
      });
    }
    if (filt.l)
      lg.children.forEach(o => {
        const P = o.geometry.attributes.position,
          A = scr(new T.Vector3(P.getX(0), P.getY(0), P.getZ(0))),
          B = scr(new T.Vector3(P.getX(1), P.getY(1), P.getZ(1)));
        if (!A[2] || !B[2]) return;
        const d = segD(sx, sy, A[0], A[1], B[0], B[1]) + 4; // à égalité, la piste passe avant le câble
        if (d < bd) {
          bd = d;
          best = o.userData.id;
        }
      });
    return best;
  }
  function tap3(px, py) {
    $('#lay').classList.remove('on');
    const g = groundAt(px, py),
      id = pickFeat(px, py, g);
    if (id) {
      select({ id });
      openSheet(id);
      return;
    }
    if (!g) {
      closeSheet();
      return;
    }
    const x = +g.x.toFixed(1),
      z = +g.z.toFixed(1);
    select({ x, z });
    const alt = Math.round(((hAt(x, z) / EX) * 10) / 10) * 10,
      np = nearestPiste(x, z);
    $('#sheetBody').innerHTML = html`<h3><span class="bg-acc badge">Relief</span>Ici · ${alt} m</h3>
      ${html`<div class="meta">
        ${np.p && np.d < 600 ? html`Piste la plus proche : <b>${np.p.n || CN[np.p.c]}</b> à ${Math.round(np.d / 10) * 10} m` : 'Loin des pistes'}
      </div>`}${html`<div class="row">
        <button class="btn acc" data-a3="pano" data-x="${x}" data-z="${z}">Quels sommets d'ici ?</button
        ><button class="btn ghost" data-a3="zoom" data-x="${x}" data-z="${z}">Zoomer ici</button
        ><button class="btn ghost" data-a3="to" data-x="${x}" data-z="${z}">Y aller</button
        ><button class="btn ghost" data-a3="from" data-x="${x}" data-z="${z}">Partir d'ici</button
        >${np.p && np.d < 600 ? html`<button class="btn ghost" data-a3="piste" data-id="${np.p.id}">Fiche de la piste</button>` : ''}
      </div>`}`;
    $('#sheet').classList.add('on');
  }
  // vol en douceur vers un point (Zoomer ici)
  function flyTo(x, z) {
    const t0 = ctl.target.clone(),
      c0 = cam.position.clone(),
      t1 = new T.Vector3(x, hAt(x, z), z),
      off = c0.clone().sub(t0),
      c1 = t1.clone().add(off.multiplyScalar(Math.max(ctl.minDistance * 3, off.length() * 0.45) / off.length()));
    const st = performance.now();
    const step = now => {
      const f = Math.min(1, (now - st) / 600),
        e = f * f * (3 - 2 * f);
      ctl.target.lerpVectors(t0, t1, e);
      cam.position.lerpVectors(c0, c1, e);
      ctl.update();
      if (f < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  {
    const P = new Map();
    let tp = null;
    on(cv, 'pointerdown', e => {
      P.set(e.pointerId, 1);
      tp = P.size === 1 && !PANO && !FLY ? { x: e.clientX, y: e.clientY, t: performance.now() } : null;
    });
    on(cv, 'pointermove', e => {
      if (tp && Math.hypot(e.clientX - tp.x, e.clientY - tp.y) > 8) tp = null;
    });
    const up = e => {
      P.delete(e.pointerId);
      if (e.type === 'pointerup' && tp && performance.now() - tp.t < 450) tap3(e.clientX, e.clientY);
      tp = null;
    };
    on(cv, 'pointerup', up);
    on(cv, 'pointercancel', up);
  }
  on($('#sheet'), 'click', e => {
    const b = e.target.closest('[data-a3]');
    if (!b) return;
    if (b.dataset.a3 === 'piste') {
      select({ id: b.dataset.id });
      openSheet(b.dataset.id);
      return;
    }
    const x = +b.dataset.x,
      z = +b.dataset.z,
      a = b.dataset.a3;
    if (a === 'pano') {
      closeSheet();
      pano(x, z, `Vue depuis ce point (${Math.round(((hAt(x, z) / EX) * 10) / 10) * 10} m)`);
    } else if (a === 'zoom') flyTo(x, z);
    else {
      closeSheet();
      pickAt(a, x, z);
    }
  });
  function onOri(e) {
    if (!PANO) return;
    const h =
      e.webkitCompassHeading !== undefined
        ? e.webkitCompassHeading
        : e.absolute && e.alpha !== null
          ? 360 - e.alpha
          : null;
    if (h === null) return;
    PANO.yaw = (h * Math.PI) / 180;
    if (e.beta !== null) PANO.pit = Math.max(-0.5, Math.min(0.5, ((e.beta - 90) * Math.PI) / 180));
    panoSet();
  }
  async function compass() {
    try {
      if (typeof DeviceOrientationEvent !== 'undefined' && DeviceOrientationEvent.requestPermission) {
        const r = await DeviceOrientationEvent.requestPermission();
        if (r !== 'granted') {
          toast('Boussole refusée');
          return;
        }
      }
      window.addEventListener('deviceorientation', onOri);
      toast('Tenez le téléphone face aux montagnes');
    } catch (e) {
      toast('Boussole indisponible : faites glisser pour tourner');
    }
  }
  // ----- Survol de l'itinéraire (trajet ou journée) : la caméra suit la ligne orange, puis montre tout
  const flyM = new T.Mesh(new T.SphereGeometry(6, 16, 12), new T.MeshBasicMaterial({ color: 0xff8a00 }));
  flyM.visible = false;
  sc.add(flyM);
  let FLY = null;
  // points de l'itinéraire, étape par étape, et « temps » de survol cumulé : une remontée, une navette ou le
  // passage d'une étape à l'autre vont trois fois plus vite qu'une piste (on vient voir les descentes)
  function flyPath() {
    const st = ROUTE && ROUTEV ? ROUTEV.steps : [],
      P = [];
    st.forEach((s, i) => {
      if (!s.pts || s.pts.length < 4) return;
      for (let j = 0; j < s.pts.length; j += 2) P.push([s.pts[j], s.pts[j + 1], i]);
    });
    if (P.length < 2) return null;
    const W = [0];
    for (let j = 1; j < P.length; j++) {
      const L = Math.hypot(P[j][0] - P[j - 1][0], P[j][1] - P[j - 1][1]);
      W.push(W[j - 1] + L * (P[j][2] === P[j - 1][2] && st[P[j][2]].kind === 'p' ? 1 : 0.3));
    }
    return { P, W, tot: W[W.length - 1], st };
  }
  function flyAt(F, w) {
    const { P, W } = F;
    let a = 0,
      b = W.length - 1;
    while (b - a > 1) {
      const m = (a + b) >> 1;
      if (W[m] <= w) a = m;
      else b = m;
    }
    const f = W[b] > W[a] ? Math.min(1, Math.max(0, (w - W[a]) / (W[b] - W[a]))) : 0;
    return {
      x: P[a][0] + (P[b][0] - P[a][0]) * f,
      z: P[a][1] + (P[b][1] - P[a][1]) * f,
      i: f < 0.5 ? P[a][2] : P[b][2]
    };
  }
  const flyLbl = (F, i) => {
    const s = F.st[i],
      n = s.lab.replace(/^\d+\.\s*/, '');
    return s.kind === 'p' ? `${n} · ${CN[s.c] || 'piste'}` : s.kind === 'l' ? `↑ ${n}` : n;
  };
  function flyStart() {
    if (FLY) return flyStop();
    const F = flyPath();
    if (!F) {
      toast("Calculez d'abord un trajet ou une journée, puis « Voir sur la carte »");
      return;
    }
    if (PANO) panoOff();
    closeSheet();
    select(null);
    const now = performance.now();
    FLY = {
      F,
      dur: Math.min(45, Math.max(20, 12 + F.tot / 150)) * 1000,
      look: Math.max(40, Math.min(120, F.tot / 40)),
      wait: 1000, // une seconde pour rejoindre le départ
      f: 0, // avancement de 0 à 1
      last: now,
      raf: 0,
      step: -1,
      c: cam.position.clone(),
      g: ctl.target.clone()
    };
    ctl.enabled = false;
    moving(true);
    flyM.visible = true;
    $('#flybar').classList.add('on');
    flySpeedLbl();
    $('#fly3d').textContent = '■ Arrêter le survol';
    // « Réduire les animations » (réglage d'accessibilité) : pas de mouvement, directement la vue d'ensemble
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return flyEnd();
    FLY.raf = requestAnimationFrame(flyTick);
  }
  function flyTick(now) {
    if (!FLY) return;
    const { F } = FLY,
      dt = Math.min(0.1, (now - FLY.last) / 1000);
    FLY.last = now;
    // vitesse ×1, ×2 ou ×4 : l'avancement et l'amortissement de la caméra suivent
    if (FLY.wait > 0) FLY.wait -= dt * 1000;
    else FLY.f = Math.min(1, FLY.f + (dt * 1000 * FLY_SPEED) / FLY.dur);
    const f = FLY.f;
    const w = f * F.tot,
      p = flyAt(F, w),
      q = flyAt(F, Math.min(F.tot, w + FLY.look)),
      b = flyAt(F, Math.max(0, w - FLY.look));
    let dx = q.x - b.x,
      dz = q.z - b.z;
    const n = Math.hypot(dx, dz) || 1;
    dx /= n;
    dz /= n;
    const py = hAt(p.x, p.z),
      g = new T.Vector3(p.x + dx * 60, hAt(p.x + dx * 60, p.z + dz * 60), p.z + dz * 60),
      c = new T.Vector3(p.x - dx * 230, 0, p.z - dz * 230);
    c.y = Math.max(py, hAt(c.x, c.z)) + 170;
    // caméra amortie : pas d'à-coups dans les virages
    const a = 1 - Math.exp(-dt * 2.5 * FLY_SPEED);
    FLY.c.lerp(c, a);
    FLY.g.lerp(g, a);
    FLY.c.y = Math.max(FLY.c.y, hAt(FLY.c.x, FLY.c.z) + 40);
    cam.position.copy(FLY.c);
    cam.lookAt(FLY.g);
    flyM.position.set(p.x, py + 6, p.z);
    if (p.i !== FLY.step) {
      FLY.step = p.i;
      $('#flyTxt').textContent = flyLbl(F, p.i);
    }
    $('#flyP').style.width = (f * 100).toFixed(1) + '%';
    detail();
    draw3();
    if (f < 1) FLY.raf = requestAnimationFrame(flyTick);
    else flyEnd();
  }
  // fin du survol : recul en douceur pour voir tout l'itinéraire, puis la main revient à l'utilisateur
  function flyEnd() {
    const { F } = FLY;
    cancelAnimationFrame(FLY.raf);
    let x0 = 1e9,
      z0 = 1e9,
      x1 = -1e9,
      z1 = -1e9;
    F.P.forEach(([x, z]) => {
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      z0 = Math.min(z0, z);
      z1 = Math.max(z1, z);
    });
    const cx0 = (x0 + x1) / 2,
      cz0 = (z0 + z1) / 2,
      r = Math.max(x1 - x0, z1 - z0, 150),
      g1 = new T.Vector3(cx0, hAt(cx0, cz0), cz0),
      c1 = g1.clone().add(new T.Vector3(0.14, 0.6, 0.79).normalize().multiplyScalar(Math.min(4000, r * 1.5 + 250))),
      c0 = cam.position.clone(),
      gg0 = FLY.g.clone(),
      st = performance.now();
    $('#flyTxt').textContent = 'Tout l’itinéraire';
    $('#flyP').style.width = '100%';
    const step = now => {
      if (!FLY) return;
      const f = Math.min(1, (now - st) / 1500),
        e = f * f * (3 - 2 * f);
      cam.position.lerpVectors(c0, c1, e);
      FLY.g.lerpVectors(gg0, g1, e);
      cam.lookAt(FLY.g);
      draw3();
      if (f < 1) FLY.raf = requestAnimationFrame(step);
      else flyStop();
    };
    FLY.raf = requestAnimationFrame(step);
  }
  // arrêt (bouton, doigt sur la 3D ou fin) : la caméra reste où elle est, on peut tourner et zoomer
  function flyStop() {
    if (!FLY) return;
    cancelAnimationFrame(FLY.raf);
    ctl.target.copy(FLY.g);
    FLY = null;
    ctl.enabled = true;
    ctl.update();
    moving(false);
    detail();
    flyM.visible = false;
    $('#flybar').classList.remove('on');
    $('#fly3d').textContent = '▶ Survoler l’itinéraire';
    draw3();
  }
  // un doigt posé sur la 3D pendant le survol l'arrête (sans ouvrir de fiche : voir le « tap » plus haut)
  on(cv, 'pointerdown', () => FLY && flyStop());
  // ----- Zones détaillées : autour de l'endroit regardé, un morceau de relief habillé d'un fond plus fin
  // que le fond général. Elles reprennent exactement les points du relief (pas de décalage) et suivent la caméra.
  //  1. zone moyenne : plan ou photo IGN détaillés fournis avec l'appli (fond/*_h*.webp, 2,3 m par pixel, hors ligne) ;
  //  2. zone proche, de près seulement : tuiles IGN très détaillées (environ 0,85 m par pixel), chargées en ligne
  //     comme sur la carte 2D et gardées en cache par le service worker ; sans elles, la zone 1 reste visible.
  const cellX = (XE - XW) / (GW - 1),
    cellZ = (ZS - ZN) / (GH - 1);
  // bords fondus (petit masque agrandi) : pas de cassure nette entre une zone détaillée et le reste
  const dmask = document.createElement('canvas');
  dmask.width = dmask.height = 64;
  {
    const g = dmask.getContext('2d'),
      id = g.createImageData(64, 64);
    for (let y = 0; y < 64; y++)
      for (let x = 0; x < 64; x++) {
        const e = Math.min(x, y, 63 - x, 63 - y) / 8;
        id.data[(y * 64 + x) * 4 + 3] = Math.round(Math.min(1, e) * 255);
      }
    g.putImageData(id, 0, 0);
  }
  const DT = new Map(); // tuiles déjà chargées (fournies avec l'appli et en ligne)
  let dDead = false;
  const dTile = (i, j) => {
    const kk = mode3 + i + '_' + j;
    if (!DT.has(kk))
      DT.set(
        kk,
        loadImg(`fond/${mode3}_h${i}_${j}.webp`).catch(() => null)
      );
    return DT.get(kk);
  };
  const hiTiles = (x0, z0, x1, z1) => {
    const need = [];
    for (let i = 0; i < HX; i++)
      for (let j = 0; j < HY; j++) {
        const [a, b] = PRJ(HL0 + i * HD, HLA - j * HDL),
          [c, d] = PRJ(HL0 + (i + 1) * HD, HLA - (j + 1) * HDL);
        if (c > x0 && a < x1 && d > z0 && b < z1) need.push({ a, b, c, d, p: dTile(i, j) });
      }
    return need;
  };
  const WZ = 17;
  const wTile = (L, x, y) => {
    const kk = L + WZ + '/' + x + '/' + y;
    if (!DT.has(kk))
      DT.set(
        kk,
        new Promise(ok => {
          const i = new Image();
          i.crossOrigin = 'anonymous'; // sinon la texture 3D serait refusée
          i.onload = () => ok(i);
          i.onerror = () => {
            DT.delete(kk); // réessayée plus tard (réseau revenu)
            ok(null);
          };
          i.src = wURL(L, WZ, x, y);
        })
      );
    return DT.get(kk);
  };
  const wTiles = (x0, z0, x1, z1) => {
    const L = mode3 === 'ortho' ? 'ortho' : 'plan',
      tx0 = lo2t(x0 / KX + 6.85, WZ),
      tx1 = lo2t(x1 / KX + 6.85, WZ),
      ty0 = la2t(45.53 - z0 / KY, WZ),
      ty1 = la2t(45.53 - z1 / KY, WZ),
      need = [];
    if ((tx1 - tx0 + 1) * (ty1 - ty0 + 1) > 100) return need;
    for (let x = tx0; x <= tx1; x++)
      for (let y = ty0; y <= ty1; y++) {
        const [a, b] = PRJf(t2lo(x, WZ), t2la(y, WZ)),
          [c, d] = PRJf(t2lo(x + 1, WZ), t2la(y + 1, WZ));
        need.push({ a, b, c, d, p: wTile(L, x, y), w: 1 });
      }
    return need;
  };
  // o : DS côté (unités de carte, 10 m), DPX taille de l'image, maxD distance de caméra au-delà de laquelle
  // la zone disparaît, off décalage de profondeur (devant la zone précédente), src tuiles à dessiner, ok() permise
  function makePatch(o) {
    const { DS, DPX } = o,
      DNX = Math.round(DS / cellX),
      DNZ = Math.round(DS / cellZ),
      dcv = document.createElement('canvas');
    dcv.width = dcv.height = DPX;
    const dcx = dcv.getContext('2d'),
      dtex = new T.CanvasTexture(dcv);
    dtex.anisotropy = R.capabilities.getMaxAnisotropy();
    const dgeo = new T.PlaneGeometry(DNX * cellX, DNZ * cellZ, DNX, DNZ);
    dgeo.rotateX(-Math.PI / 2);
    dgeo.translate((DNX * cellX) / 2, 0, (DNZ * cellZ) / 2); // origine au coin nord-ouest
    const dmesh = new T.Mesh(
      dgeo,
      new T.MeshLambertMaterial({
        map: dtex,
        transparent: true,
        polygonOffset: true,
        polygonOffsetFactor: -2 * o.off,
        polygonOffsetUnits: -4 * o.off
      })
    );
    dmesh.visible = false;
    dmesh.renderOrder = o.off;
    sc.add(dmesh);
    let DC = null,
      dBusy = false,
      dWant = false;
    const hide = () => {
      if (dmesh.visible) {
        dmesh.visible = false;
        draw3();
      }
    };
    // f = true : redessiner même sans déplacement (itinéraire, sélection, fond ou calque soleil changés)
    function detail(f) {
      const t = FLY ? FLY.g : ctl.target;
      if (!o.ok() || cam.position.distanceTo(t) > o.maxD) return hide();
      // en vue inclinée, on regarde surtout le premier plan : la zone avance vers la caméra
      const vx = cam.position.x - t.x,
        vz = cam.position.z - t.z,
        vl = Math.hypot(vx, vz) || 1,
        sh = Math.min(DS * 0.3, vl * 0.5),
        c = { x: t.x + (vx / vl) * sh, z: t.z + (vz / vl) * sh };
      if (!f && DC && dmesh.visible && Math.hypot(c.x - DC.x, c.z - DC.z) < DS * 0.22) return;
      dWant = true;
      if (!dBusy) dBuild(c.x, c.z);
    }
    async function dBuild(x, z) {
      dBusy = true;
      dWant = false;
      const c0 = Math.max(0, Math.min(GW - 1 - DNX, Math.round((x - XW) / cellX - DNX / 2))),
        r0 = Math.max(0, Math.min(GH - 1 - DNZ, Math.round((z - ZN) / cellZ - DNZ / 2))),
        x0 = XW + c0 * cellX,
        z0 = ZN + r0 * cellZ,
        x1 = x0 + DNX * cellX,
        z1 = z0 + DNZ * cellZ,
        sx = DPX / (x1 - x0),
        sz = DPX / (z1 - z0);
      const need = o.src(x0, z0, x1, z1);
      for (const t of need) t.im = await t.p;
      if (dDead) return;
      // zone proche sans aucune tuile en ligne (hors réseau, rien en cache) : inutile, la zone moyenne suffit
      if (need.some(t => t.w) && !need.some(t => t.w && t.im)) {
        dBusy = false;
        DC = null;
        hide();
        return;
      }
      const im = T3 ? T3.img : img;
      dcx.globalCompositeOperation = 'source-over';
      dcx.globalAlpha = 1;
      dcx.clearRect(0, 0, DPX, DPX);
      // fond général d'abord (au cas où une tuile manque), puis les tuiles détaillées
      dcx.drawImage(
        im,
        ((x0 - XW) / (XE - XW)) * im.width,
        ((z0 - ZN) / (ZS - ZN)) * im.height,
        ((x1 - x0) / (XE - XW)) * im.width,
        ((z1 - z0) / (ZS - ZN)) * im.height,
        0,
        0,
        DPX,
        DPX
      );
      need.forEach(
        t => t.im && dcx.drawImage(t.im, (t.a - x0) * sx, (t.b - z0) * sz, (t.c - t.a) * sx, (t.d - t.b) * sz)
      );
      layers({ c: dcx, x0, z0, sx, sz }, o.lw);
      dcx.globalCompositeOperation = 'destination-in';
      dcx.drawImage(dmask, 0, 0, DPX, DPX);
      dcx.globalCompositeOperation = 'source-over';
      const P = dgeo.attributes.position;
      for (let i = 0; i < P.count; i++) {
        const col = i % (DNX + 1),
          row = (i / (DNX + 1)) | 0;
        P.setY(i, (H[(r0 + row) * GW + c0 + col] / 100) * EX + 0.05 * o.off);
      }
      P.needsUpdate = true;
      dgeo.computeVertexNormals();
      dgeo.computeBoundingSphere();
      dmesh.position.set(x0, 0, z0);
      dtex.needsUpdate = true;
      dmesh.visible = true;
      DC = { x: (x0 + x1) / 2, z: (z0 + z1) / 2 };
      dBusy = false;
      draw3();
      if (dWant) detail(true); // la caméra a bougé pendant le chargement
    }
    return {
      detail,
      get on() {
        return dmesh.visible;
      },
      dispose() {
        dtex.dispose();
        dcv.width = dcv.height = 0;
      }
    };
  }
  const P1 = makePatch({
      DS: phone ? 340 : 470,
      DPX: phone ? 1536 : 2048,
      maxD: 2200,
      off: 1,
      lw: 0.6,
      ok: () => true,
      src: hiTiles
    }),
    P2 = makePatch({
      DS: phone ? 140 : 200,
      DPX: phone ? 1792 : 2048,
      maxD: 520,
      off: 2,
      lw: 0.45,
      // pas pendant le survol (trop de chargements) ni en mode économie
      ok: () => HOSTED && !FLY && !(ST && ST.eco),
      src: (x0, z0, x1, z1) => {
        const w = wTiles(x0, z0, x1, z1),
          keep = new Set(w.map(t => t.p));
        // n'en garder en mémoire que les tuiles en ligne de la zone actuelle
        for (const [kk, v] of DT) if (kk.includes('/') && !keep.has(v)) DT.delete(kk);
        return [...hiTiles(x0, z0, x1, z1), ...w];
      }
    });
  function detail(f) {
    P1.detail(f);
    P2.detail(f);
  }
  // ----- Résolution qui s'adapte : un peu moins fine pendant les mouvements (fluide), nette à l'arrêt
  const PR_HI = Math.min(devicePixelRatio, 2),
    PR_LO = Math.min(devicePixelRatio, 1.25);
  let prT = 0,
    dT = 0;
  function setPR(v) {
    if (R.getPixelRatio() === v) return;
    R.setPixelRatio(v);
    size();
  }
  function moving(on) {
    clearTimeout(prT);
    if (on) setPR(PR_LO);
    else prT = setTimeout(() => setPR(PR_HI), 250);
  }
  ctl.addEventListener('start', () => moving(true));
  ctl.addEventListener('end', () => {
    moving(false);
    detail();
  });
  ctl.addEventListener('change', () => {
    // pendant un glissement : au plus une vérification de la zone détaillée toutes les 0,4 s
    const t = performance.now();
    if (t - dT > 400) {
      dT = t;
      detail();
    }
  });
  T3 = {
    img,
    paint,
    size,
    setImg(i) {
      this.img = i;
      paint();
    },
    me(x, y) {
      meM.position.set(x, hAt(x, y) + 6, y);
      meM.visible = true;
      draw3();
    },
    pano,
    panoOff,
    compass,
    fly: flyStart,
    flyStop,
    get pano_on() {
      return !!PANO;
    },
    lbP: () => (PANO ? PANO.lb : null),
    select,
    get sel() {
      return SEL;
    },
    dispose() {
      if (FLY) flyStop();
      dDead = true;
      clearTimeout(prT);
      P1.dispose();
      P2.dispose();
      DT.clear();
      V3 = { t: ctl.target.toArray(), c: cam.position.toArray() };
      ac.abort();
      ro.disconnect();
      if (qd) cancelAnimationFrame(qd);
      ctl.dispose();
      sc.traverse(o => {
        if (o.geometry) o.geometry.dispose();
        if (o.material) o.material.dispose();
      });
      tex.dispose();
      tc.width = tc.height = 0; // libère tout de suite la mémoire de l'image du fond
      R.dispose();
      R.forceContextLoss();
      // nouvelle toile : l'ancienne, dont le contexte graphique est perdu, ne peut pas servir deux fois
      const nc = cv.cloneNode(false);
      cv.replaceWith(nc);
      $('#lab3d').textContent = '';
    }
  };
  paint();
  size();
  if (ME) T3.me(ME.x, ME.y);
}
$('#b3d').onclick = open3d;
// un itinéraire affiché qu'on peut survoler (au moins une étape avec un tracé)
const flyOk = () => !!(ROUTE && ROUTEV && ROUTEV.steps.some(s => s.pts && s.pts.length >= 4));
$('#fly3d').onclick = () => T3 && T3.fly();
$('#flyX').onclick = () => T3 && T3.flyStop();
// vitesse du survol, gardée pour le survol suivant
let FLY_SPEED = 1;
const flySpeedLbl = () => {
  $('#flyS').textContent = '×' + FLY_SPEED;
  $('#flyS').setAttribute('aria-label', `Vitesse du survol : fois ${FLY_SPEED}, toucher pour changer`);
};
$('#flyS').onclick = () => {
  FLY_SPEED = FLY_SPEED >= 4 ? 1 : FLY_SPEED * 2;
  flySpeedLbl();
};
// depuis le bandeau de l'itinéraire (carte 2D) : ouvre la 3D et lance le survol
$('#bannerFly').onclick = async () => {
  await open3d();
  if (T3) T3.fly();
};
$('#x3d').onclick = close3d;
$('#pano3d').onclick = () => {
  if (!T3) return;
  if (ME) T3.pano(ME.x, ME.y, 'Vue depuis ma position');
  else {
    const c = zc();
    const x = (c.x - tx) / k,
      y = (c.y - ty) / k;
    T3.pano(x, y, 'Vue depuis le centre de la carte 2D');
  }
};
$('#panoX').onclick = () => T3 && T3.panoOff();
$('#panoC').onclick = () => T3 && T3.compass();
$('#bg3d').onclick = async () => {
  if (!T3) return;
  mode3 = mode3 === 'plan' ? 'ortho' : 'plan';
  $('#bg3d').textContent = mode3 === 'plan' ? 'Fond : Plan IGN' : 'Fond : Photo';
  msg3('Chargement…');
  const t3 = T3,
    m = mode3;
  try {
    const im = await loadImg(`fond/${m}_3d.webp`);
    // 3D fermée (ou fond rechangé) pendant le chargement : rien à appliquer
    if (T3 === t3 && mode3 === m) t3.setImg(im);
  } catch (e) {}
  if (T3 === t3) msg3('');
};
