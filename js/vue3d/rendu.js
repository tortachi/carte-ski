// @ts-check
/*
 * Vue 3D — Caméra à manipuler au doigt (OrbitControls), dessin d'une image (draw3), taille de la toile.
 * Appelé une fois par monter3d (vue-3d.js) à l'ouverture : V contient ce que les morceaux précédents ont créé
 * (scène, caméra…), et reçoit ce que celui-ci partage avec les suivants.
 */
import { carteSvg, chevauche } from '../base/outils.js';
import { ecrire } from '../base/stockage.js';
import { filtres, VUE_3D } from '../etat.js';
import { camera3dGardee, CLE_QUALITE_3D, message3d } from './commun.js';
/** @type {(V: import('./commun.js').Morceaux) => void} */
export function installerRendu(V) {
  const { LB, R, T, cam, cv, hAt, on, paint, sc } = V;
  Object.assign(V, { draw3, size });
  const ctl = new T.OrbitControls(cam, cv);
  ctl.target.set(680, hAt(680, 760), 760);
  cam.position.set(860, 980, 2020);
  ctl.maxPolarAngle = Math.PI * 0.47;
  ctl.minDistance = 80;
  ctl.maxDistance = 4500;
  ctl.screenSpacePanning = false;
  if (camera3dGardee) {
    ctl.target.fromArray(camera3dGardee.t);
    cam.position.fromArray(camera3dGardee.c);
  }
  ctl.update();
  const v = new T.Vector3();
  V.qd = 0;
  /** @type {(el: HTMLElement, visible: boolean, x: number, y: number) => void} */
  const placer = (el, visible, x, y) => {
    el.style.display = visible ? '' : 'none';
    if (!visible) return;
    el.style.left = x.toFixed(1) + 'px';
    el.style.top = y.toFixed(1) + 'px';
  };
  function draw3() {
    if (V.qd) return;
    V.qd = requestAnimationFrame(() => {
      V.qd = 0;
      R.render(sc, cam);
      const w = cv.clientWidth,
        h = cv.clientHeight;
      /** @type {number[][]} */
      const placed = [];
      const lbp = VUE_3D && VUE_3D.lbP && VUE_3D.lbP();
      if (lbp) {
        lbp.forEach((/** @type {any} */ l) => {
          v.copy(l.v).project(cam);
          let ok = v.z < 1 && Math.abs(v.x) < 1.05 && v.y < 1.05 && v.y > -1;
          const sx = ((v.x + 1) / 2) * w,
            sy = ((1 - v.y) / 2) * h;
          if (ok) {
            const bw = l.el.textContent.length * 6.5 + 12,
              bx = [sx - bw / 2, sy - 20, sx + bw / 2, sy];
            if (placed.some(p => chevauche(bx, p))) ok = false;
            else placed.push(bx);
          }
          placer(l.el, ok, sx, sy);
        });
        return;
      }
      LB.forEach((/** @type {any} */ l) => {
        v.copy(l.v).project(cam);
        const d = cam.position.distanceTo(l.v);
        const isP = l.c === 'poi3';
        const op = isP && l.el.classList.contains('open');
        let ok =
          v.z < 1 &&
          Math.abs(v.x) < 1.1 &&
          Math.abs(v.y) < 1.1 &&
          (l.c === '' || (isP ? (op || d < 2800) && filtres[l.f] && !carteSvg.classList.contains('hl') : d < 2300));
        const sx = ((v.x + 1) / 2) * w,
          sy = ((1 - v.y) / 2) * h;
        if (ok) {
          const bw = isP && !op ? 24 : l.el.textContent.length * 7 + 12,
            bx = isP ? [sx - bw / 2, sy - 12, sx + bw / 2, sy + 12, 1] : [sx - bw / 2, sy - 20, sx + bw / 2, sy, 0];
          if ((isP && !op ? placed.filter(p => p[4]) : placed).some(p => chevauche(bx, p))) ok = false;
          else placed.push(bx);
        }
        placer(l.el, ok, sx, sy);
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
  on(cv, 'webglcontextlost', (/** @type {Event} */ e) => {
    e.preventDefault();
    ecrire(CLE_QUALITE_3D, 'low'); // mémoire graphique saturée : 3D plus légère à la prochaine ouverture
    message3d('3D en pause : revenez dans quelques secondes');
  });
  on(cv, 'webglcontextrestored', () => {
    message3d('');
    paint();
    size();
  });
  const meM = new T.Mesh(new T.SphereGeometry(7, 16, 12), new T.MeshBasicMaterial({ color: 0x1a73e8 }));
  meM.visible = false;
  sc.add(meM);
  Object.assign(V, { ctl, meM, ro, v });
}
