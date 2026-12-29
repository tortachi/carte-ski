// @ts-check
/*
 * Vue 3D — Survol de l'itinéraire : la caméra suit le trajet calculé.
 * Appelé une fois par monter3d (vue-3d.js) à l'ouverture : V contient ce que les morceaux précédents ont créé
 * (scène, caméra…), et reçoit ce que celui-ci partage avec les suivants.
 */
import { NOM_COULEUR } from '../base/constantes.js';
import { $, avertir } from '../base/outils.js';
import { fermerFiche } from '../carte/panneau.js';
import { TRAJET, VUE_TRAJET } from '../trajet/trace.js';
import { texteVitesseSurvol, VITESSE_SURVOL } from './commun.js';
/** @type {(V: import('./commun.js').Morceaux) => void} */
export function installerSurvol(V) {
  const { T, cam, ctl, cv, draw3, hAt, on, panoOff, sc, select } = V;
  Object.assign(V, { flyStart, flyStop });
  // ----- Survol de l'itinéraire (trajet ou journée) : la caméra suit la ligne orange, puis montre tout
  const flyM = new T.Mesh(new T.SphereGeometry(6, 16, 12), new T.MeshBasicMaterial({ color: 0xff8a00 }));
  flyM.visible = false;
  sc.add(flyM);
  V.FLY = null;
  // points de l'itinéraire, étape par étape, et « temps » de survol cumulé : une remontée, une navette ou le
  // passage d'une étape à l'autre vont trois fois plus vite qu'une piste (on vient voir les descentes)
  function flyPath() {
    const st = TRAJET && VUE_TRAJET ? VUE_TRAJET.steps : [];
    /** @type {[x: number, z: number, etape: number][]} */
    const P = [];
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
  /** @type {(F: NonNullable<ReturnType<typeof flyPath>>, w: number) => { x: number, z: number, i: number }} */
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
  /** @type {(F: NonNullable<ReturnType<typeof flyPath>>, i: number) => string} */
  const flyLbl = (F, i) => {
    const s = F.st[i],
      n = s.lab.replace(/^\d+\.\s*/, '');
    return s.kind === 'p' ? `${n} · ${NOM_COULEUR[s.c] || 'piste'}` : s.kind === 'l' ? `↑ ${n}` : n;
  };
  function flyStart() {
    if (V.FLY) return flyStop();
    const F = flyPath();
    if (!F) {
      avertir("Calculez d'abord un trajet ou une journée, puis « Voir sur la carte »");
      return;
    }
    if (V.PANO) panoOff();
    fermerFiche();
    select(null);
    const now = performance.now();
    V.FLY = {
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
    V.moving(true);
    flyM.visible = true;
    $('#flybar').classList.add('on');
    texteVitesseSurvol();
    $('#fly3d').textContent = '■ Arrêter le survol';
    // « Réduire les animations » (réglage d'accessibilité) : pas de mouvement, directement la vue d'ensemble
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return flyEnd();
    V.FLY.raf = requestAnimationFrame(flyTick);
  }
  /** @type {(now: number) => void} */
  function flyTick(now) {
    if (!V.FLY) return;
    const { F } = V.FLY,
      dt = Math.min(0.1, (now - V.FLY.last) / 1000);
    V.FLY.last = now;
    // vitesse ×1, ×2 ou ×4 : l'avancement et l'amortissement de la caméra suivent
    if (V.FLY.wait > 0) V.FLY.wait -= dt * 1000;
    else V.FLY.f = Math.min(1, V.FLY.f + (dt * 1000 * VITESSE_SURVOL) / V.FLY.dur);
    const f = V.FLY.f;
    const w = f * F.tot,
      p = flyAt(F, w),
      q = flyAt(F, Math.min(F.tot, w + V.FLY.look)),
      b = flyAt(F, Math.max(0, w - V.FLY.look));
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
    const a = 1 - Math.exp(-dt * 2.5 * VITESSE_SURVOL);
    V.FLY.c.lerp(c, a);
    V.FLY.g.lerp(g, a);
    V.FLY.c.y = Math.max(V.FLY.c.y, hAt(V.FLY.c.x, V.FLY.c.z) + 40);
    cam.position.copy(V.FLY.c);
    cam.lookAt(V.FLY.g);
    flyM.position.set(p.x, py + 6, p.z);
    if (p.i !== V.FLY.step) {
      V.FLY.step = p.i;
      $('#flyTxt').textContent = flyLbl(F, p.i);
    }
    $('#flyP').style.width = (f * 100).toFixed(1) + '%';
    V.detail();
    draw3();
    if (f < 1) V.FLY.raf = requestAnimationFrame(flyTick);
    else flyEnd();
  }
  // fin du survol : recul en douceur pour voir tout l'itinéraire, puis la main revient à l'utilisateur
  function flyEnd() {
    const { F } = V.FLY;
    cancelAnimationFrame(V.FLY.raf);
    let x0 = 1e9,
      z0 = 1e9,
      x1 = -1e9,
      z1 = -1e9;
    F.P.forEach((/** @type {number[]} */ [x, z]) => {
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
      gg0 = V.FLY.g.clone(),
      st = performance.now();
    $('#flyTxt').textContent = 'Tout l’itinéraire';
    $('#flyP').style.width = '100%';
    const step = (/** @type {number} */ now) => {
      if (!V.FLY) return;
      const f = Math.min(1, (now - st) / 1500),
        e = f * f * (3 - 2 * f);
      cam.position.lerpVectors(c0, c1, e);
      V.FLY.g.lerpVectors(gg0, g1, e);
      cam.lookAt(V.FLY.g);
      draw3();
      if (f < 1) V.FLY.raf = requestAnimationFrame(step);
      else flyStop();
    };
    V.FLY.raf = requestAnimationFrame(step);
  }
  // arrêt (bouton, doigt sur la 3D ou fin) : la caméra reste où elle est, on peut tourner et zoomer
  function flyStop() {
    if (!V.FLY) return;
    cancelAnimationFrame(V.FLY.raf);
    ctl.target.copy(V.FLY.g);
    V.FLY = null;
    ctl.enabled = true;
    ctl.update();
    V.moving(false);
    V.detail();
    flyM.visible = false;
    $('#flybar').classList.remove('on');
    $('#fly3d').textContent = '▶ Survoler l’itinéraire';
    draw3();
  }
  // un doigt posé sur la 3D pendant le survol l'arrête (sans ouvrir de fiche : voir le « toucher » plus haut)
  on(cv, 'pointerdown', () => V.FLY && flyStop());
}
