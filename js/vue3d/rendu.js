/*
 * Vue 3D — Caméra à manipuler au doigt (OrbitControls), dessin d'une image (draw3), taille de la toile.
 * Appelé une fois par init3d (vue-3d.js) à l'ouverture : V contient ce que les morceaux précédents ont créé
 * (scène, caméra…), et reçoit ce que celui-ci partage avec les suivants.
 */
import { svg } from '../base/outils.js';
import { save } from '../base/stockage.js';
import { filt, T3 } from '../etat.js';
import { msg3, Q3_KEY, V3 } from './commun.js';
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
  if (V3) {
    ctl.target.fromArray(V3.t);
    cam.position.fromArray(V3.c);
  }
  ctl.update();
  const v = new T.Vector3();
  V.qd = 0;
  function draw3() {
    if (V.qd) return;
    V.qd = requestAnimationFrame(() => {
      V.qd = 0;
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
  Object.assign(V, { ctl, meM, ro, v });
}
