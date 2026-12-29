// @ts-check
/*
 * Vue 3D — Panorama « Quel est ce sommet ? » : la caméra se place au point touché et nomme les sommets.
 * Appelé une fois par monter3d (vue-3d.js) à l'ouverture : V contient ce que les morceaux précédents ont créé
 * (scène, caméra…), et reçoit ce que celui-ci partage avec les suivants.
 */
import { projeter } from '../base/constantes.js';
import { $ } from '../base/outils.js';
import { EXAGERATION, orientationTexte, X_EST, X_OUEST, Z_NORD, Z_SUD } from '../carte/relief.js';
import { POINTS } from '../etat.js';
import { CAPTEURS } from './commun.js';
/** @type {(V: import('./commun.js').Morceaux) => void} */
export function installerPanorama(V) {
  const { LB, T, cam, ctl, cv, draw3, hAt, on } = V;
  Object.assign(V, { pano, panoOff, panoSet });
  // ----- panorama « Quel est ce sommet ? »
  V.PANO = null;
  /** @type {[string, number, number, number][]} */
  const lointains = [
    ['Mont Blanc', 6.8652, 45.8326, 4808],
    ['Grande Casse', 6.8274, 45.4047, 3855]
  ];
  const FAR = lointains.map(([n, lo, la, e]) => {
    const [x, y] = projeter(lo, la);
    return { n, x, y, e, far: 1 };
  });
  function panoSet() {
    const d = new T.Vector3(
      Math.sin(V.PANO.yaw) * Math.cos(V.PANO.pit),
      Math.sin(V.PANO.pit),
      -Math.cos(V.PANO.yaw) * Math.cos(V.PANO.pit)
    );
    cam.position.copy(V.PANO.eye);
    cam.lookAt(V.PANO.eye.clone().add(d));
    const deg = ((V.PANO.yaw * 180) / Math.PI + 360) % 360;
    $('#panoTxt').textContent = `${V.PANO.lbl} · regard vers ${orientationTexte(deg)} (${Math.round(deg)}°)`;
    draw3();
  }
  /** @type {(x: number, y: number, lbl: string) => void} */
  function pano(x, y, lbl) {
    if (V.FLY) V.flyStop(); // sinon le survol et le panorama se disputent la caméra
    if (V.PANO) V.PANO.lb.forEach((/** @type {any} */ l) => l.el.remove()); // déjà ouvert : enlever les noms affichés
    const z0 = hAt(x, y);
    V.PANO = {
      eye: new T.Vector3(x, z0 + 0.25 + (3 * EXAGERATION) / 10, y),
      yaw: V.PANO ? V.PANO.yaw : 0,
      pit: 0,
      lbl
    };
    ctl.enabled = false;
    cam.fov = 55;
    cam.updateProjectionMatrix();
    // sommets visibles (ligne de vue sur le relief IGN)
    /** @type {any[]} */
    const pk = [
      ...POINTS.filter(o => o.t === 'pic' && o.n && o.e).map(o => ({ n: o.n, x: o.x, y: o.y, e: +o.e })),
      ...FAR
    ];
    const ez = V.PANO.eye.y;
    V.PANO.lb = pk
      .map(p => {
        const d = Math.hypot(p.x - x, p.y - y);
        if (d < 20) return null;
        const pz = (p.e / 10) * EXAGERATION;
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
          const drop = ((d * 10) ** 2 / (2 * 6371000) / 10) * EXAGERATION;
          const ang = (pz - drop - ez) / d;
          const ux = (p.x - x) / d,
            uy = (p.y - y) / d;
          for (let t = 8; ; t += 4) {
            const qx = x + ux * t,
              qy = y + uy * t;
            if (qx < X_OUEST || qx > X_EST || qy < Z_NORD || qy > Z_SUD) break;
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
    LB.forEach((/** @type {any} */ l) => (l.el.style.display = 'none'));
    $('#panobar').classList.add('on');
    panoSet();
  }
  function panoOff() {
    if (!V.PANO) return;
    V.PANO.lb.forEach((/** @type {any} */ l) => l.el.remove());
    V.PANO = null;
    ctl.enabled = true;
    cam.fov = 45;
    cam.updateProjectionMatrix();
    ctl.target.set(680, hAt(680, 760), 760);
    cam.position.set(860, 980, 2020);
    ctl.update();
    $('#panobar').classList.remove('on');
    for (const type of CAPTEURS) window.removeEventListener(type, V.onOri);
    draw3();
  }
  /** Doigt et regard au début du geste. @type {{ x: number, y: number, yaw: number, pit: number } | null} */
  let pd = null;
  on(cv, 'pointerdown', (/** @type {PointerEvent} */ e) => {
    if (V.PANO) {
      pd = { x: e.clientX, y: e.clientY, yaw: V.PANO.yaw, pit: V.PANO.pit };
      cv.setPointerCapture(e.pointerId);
    }
  });
  on(cv, 'pointermove', (/** @type {PointerEvent} */ e) => {
    if (V.PANO && pd) {
      V.PANO.yaw = pd.yaw - (e.clientX - pd.x) * 0.004;
      V.PANO.pit = Math.max(-0.5, Math.min(0.5, pd.pit + (e.clientY - pd.y) * 0.003));
      panoSet();
    }
  });
  on(cv, 'pointerup', () => {
    pd = null;
  });
}
