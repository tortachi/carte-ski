// @ts-check
/*
 * Vue 3D — Toucher la 3D : piste, remontée ou point du relief sous le doigt, fiche, boussole.
 * Appelé une fois par monter3d (vue-3d.js) à l'ouverture : V contient ce que les morceaux précédents ont créé
 * (scène, caméra…), et reçoit ce que celui-ci partage avec les suivants.
 */
import { CHEMINS } from '../base/chemins.js';
import { NOM_COULEUR } from '../base/constantes.js';
import { $, avertir, html } from '../base/outils.js';
import { angleEcran } from '../carte/boussole.js';
import { pisteLaPlusProche } from '../carte/geometrie.js';
import { fermerFiche, montrerPanneau, ouvrirFiche } from '../carte/panneau.js';
import { EXAGERATION, X_EST, X_OUEST, Z_NORD, Z_SUD } from '../carte/relief.js';
import { filtres, PISTES } from '../etat.js';
import { regard } from '../logique/boussole.js';
import { choisirSurCarte } from '../trajet/lieux.js';
import { CAPTEURS } from './commun.js';
// boussole de la 3D : un seul écouteur à la fois (la 3D se rouvre, chaque ouverture refait installerToucher)
/** @type {((e: any) => void) | null} */
let ecouteOri = null;
/** @type {(V: import('./commun.js').Morceaux) => void} */
export function installerToucher(V) {
  const { T, cam, ctl, cv, draw3, hAt, lg, on, paint, pano, panoSet, sc, v } = V;
  Object.assign(V, { compass, onOri, select });
  // ----- toucher la 3D : fiche de la piste, de la remontée ou du point du relief touché
  const selM = new T.Mesh(new T.SphereGeometry(6, 16, 12), new T.MeshBasicMaterial({ color: 0xff8a00 }));
  selM.visible = false;
  sc.add(selM);
  /** Élément touché, point du relief, ou rien. @type {(s: { id?: string, x?: number, z?: number } | null) => void} */
  function select(s) {
    const was = V.SEL && V.SEL.id;
    V.SEL = s;
    selM.visible = !!(s && s.x !== undefined);
    if (selM.visible) selM.position.set(s.x, hAt(s.x, s.z) + 5, s.z);
    if (was || (s && s.id)) paint();
    else draw3();
  }
  // point du relief sous le doigt : on avance le long du rayon jusqu'à passer sous le terrain
  /** @type {(px: number, py: number) => { x: number, z: number, t: number } | null} */
  function groundAt(px, py) {
    const r = cv.getBoundingClientRect();
    const d = new T.Vector3(((px - r.left) / r.width) * 2 - 1, -((py - r.top) / r.height) * 2 + 1, 0.5)
      .unproject(cam)
      .sub(cam.position)
      .normalize();
    const o = cam.position,
      at = (/** @type {number} */ t) => [o.x + d.x * t, o.y + d.y * t, o.z + d.z * t],
      under = (/** @type {number} */ t) => {
        const [x, y, z] = at(t);
        return x >= X_OUEST && x <= X_EST && z >= Z_NORD && z <= Z_SUD && y <= hAt(x, z);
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
  /** Distance du point (px, py) au segment de a à b. @type {(px: number, py: number, ax: number, ay: number, bx: number, by: number) => number} */
  const segD = (px, py, ax, ay, bx, by) => {
    const dx = bx - ax,
      dy = by - ay,
      L = dx * dx + dy * dy;
    const u = L ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / L)) : 0;
    return Math.hypot(ax + u * dx - px, ay + u * dy - py);
  };
  /** p : THREE.Vector3. @type {(p: any) => [x: number, y: number, devant: boolean]} */
  const scr = p => {
    v.copy(p).project(cam);
    return [((v.x + 1) / 2) * cv.clientWidth, ((1 - v.y) / 2) * cv.clientHeight, v.z < 1];
  };
  // piste ou remontée la plus proche du doigt, en pixels à l'écran (au plus 22 px)
  /** @type {(px: number, py: number, g: { x: number, z: number, t: number } | null) => string | null} */
  function pickFeat(px, py, g) {
    const r = cv.getBoundingClientRect(),
      sx = px - r.left,
      sy = py - r.top;
    /** @type {string | null} */
    let best = null;
    let bd = 22;
    if (g) {
      const upp = (2 * g.t * Math.tan((cam.fov * Math.PI) / 360)) / (cv.clientHeight || 1);
      [...PISTES, ...CHEMINS].forEach(p => {
        if (!filtres['c' in p ? p.c : p.t]) return;
        p.s.forEach((/** @type {number[]} */ s) => {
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
    if (filtres.l)
      lg.children.forEach((/** @type {any} */ o) => {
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
  /** @type {(px: number, py: number) => void} */
  function tap3(px, py) {
    $('#lay').classList.remove('on');
    const g = groundAt(px, py),
      id = pickFeat(px, py, g);
    if (id) {
      select({ id });
      ouvrirFiche(id);
      return;
    }
    if (!g) {
      fermerFiche();
      return;
    }
    const x = +g.x.toFixed(1),
      z = +g.z.toFixed(1);
    select({ x, z });
    const alt = Math.round(((hAt(x, z) / EXAGERATION) * 10) / 10) * 10,
      np = pisteLaPlusProche(x, z);
    $('#sheetBody').innerHTML = html`<h3><span class="bg-acc badge">Relief</span>Ici · ${alt} m</h3>
      ${html`<div class="meta">
        ${np.p && np.d < 600 ? html`Piste la plus proche : <b>${np.p.n || NOM_COULEUR[np.p.c]}</b> à ${Math.round(np.d / 10) * 10} m` : 'Loin des pistes'}
      </div>`}${html`<div class="row">
        <button class="btn acc" data-a3="pano" data-x="${x}" data-z="${z}">Quels sommets d'ici ?</button
        ><button class="btn ghost" data-a3="zoom" data-x="${x}" data-z="${z}">Zoomer ici</button
        ><button class="btn ghost" data-a3="to" data-x="${x}" data-z="${z}">Y aller</button
        ><button class="btn ghost" data-a3="from" data-x="${x}" data-z="${z}">Partir d'ici</button
        >${np.p && np.d < 600 ? html`<button class="btn ghost" data-a3="piste" data-id="${np.p.id}">Fiche de la piste</button>` : ''}
      </div>`}`;
    montrerPanneau('');
  }
  // vol en douceur vers un point (Zoomer ici)
  /** @type {(x: number, z: number) => void} */
  function flyTo(x, z) {
    const t0 = ctl.target.clone(),
      c0 = cam.position.clone(),
      t1 = new T.Vector3(x, hAt(x, z), z),
      off = c0.clone().sub(t0),
      c1 = t1.clone().add(off.multiplyScalar(Math.max(ctl.minDistance * 3, off.length() * 0.45) / off.length()));
    const st = performance.now();
    const step = (/** @type {number} */ now) => {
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
    /** Toucher en cours : place et heure. @type {{ x: number, y: number, t: number } | null} */
    let tp = null;
    on(cv, 'pointerdown', (/** @type {PointerEvent} */ e) => {
      P.set(e.pointerId, 1);
      tp = P.size === 1 && !V.PANO && !V.FLY ? { x: e.clientX, y: e.clientY, t: performance.now() } : null;
    });
    on(cv, 'pointermove', (/** @type {PointerEvent} */ e) => {
      if (tp && Math.hypot(e.clientX - tp.x, e.clientY - tp.y) > 8) tp = null;
    });
    const up = (/** @type {PointerEvent} */ e) => {
      P.delete(e.pointerId);
      if (e.type === 'pointerup' && tp && performance.now() - tp.t < 450) tap3(e.clientX, e.clientY);
      tp = null;
    };
    on(cv, 'pointerup', up);
    on(cv, 'pointercancel', up);
  }
  on($('#sheet'), 'click', (/** @type {any} */ e) => {
    const b = e.target.closest('[data-a3]');
    if (!b) return;
    if (b.dataset.a3 === 'piste') {
      select({ id: b.dataset.id });
      ouvrirFiche(b.dataset.id);
      return;
    }
    const x = +b.dataset.x,
      z = +b.dataset.z,
      a = b.dataset.a3;
    if (a === 'pano') {
      fermerFiche();
      pano(x, z, `Vue depuis ce point (${Math.round(((hAt(x, z) / EXAGERATION) * 10) / 10) * 10} m)`);
    } else if (a === 'zoom') flyTo(x, z);
    else {
      fermerFiche();
      choisirSurCarte(a, x, z);
    }
  });
  /** @type {(e: any) => void} */
  function onOri(e) {
    if (!V.PANO) return;
    const r = regard(e, angleEcran());
    if (!r) return;
    V.PANO.yaw = (r.cap * Math.PI) / 180;
    if (r.hauteur !== null) V.PANO.pit = Math.max(-0.5, Math.min(0.5, (r.hauteur * Math.PI) / 180));
    panoSet();
  }
  async function compass() {
    try {
      if (
        typeof DeviceOrientationEvent !== 'undefined' &&
        /** @type {any} */ (DeviceOrientationEvent).requestPermission
      ) {
        const r = await /** @type {any} */ (DeviceOrientationEvent).requestPermission();
        if (r !== 'granted') {
          avertir('Boussole refusée');
          return;
        }
      }
      if (ecouteOri) for (const type of CAPTEURS) window.removeEventListener(type, ecouteOri);
      ecouteOri = onOri;
      for (const type of CAPTEURS) window.addEventListener(type, onOri);
      avertir('Tenez le téléphone face aux montagnes');
    } catch (e) {
      avertir('Boussole indisponible : faites glisser pour tourner');
    }
  }
}
