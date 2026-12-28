// @ts-check
/*
 * Vue 3D — Zoom : tuiles IGN plus détaillées plaquées sur le relief autour du centre de la vue.
 * Appelé une fois par monter3d (vue-3d.js) à l'ouverture : V contient ce que les morceaux précédents ont créé
 * (scène, caméra…), et reçoit ce que celui-ci partage avec les suivants.
 */
import { METRES_PAR_LAT, METRES_PAR_LON, projeter } from '../base/constantes.js';
import { EN_LIGNE_HTTPS } from '../base/outils.js';
import {
  LAT_DETAIL,
  latVersTuile,
  LON_DETAIL,
  lonVersTuile,
  NB_TUILES_DETAIL_X,
  NB_TUILES_DETAIL_Y,
  PAS_LAT_DETAIL,
  PAS_LON_DETAIL,
  projeterExact,
  tuileVersLat,
  tuileVersLon,
  urlTuileIgn
} from '../carte/tuiles.js';
import {
  chargerImage,
  EXAGERATION,
  HAUTEUR_RELIEF,
  LARGEUR_RELIEF,
  X_EST,
  X_OUEST,
  Z_NORD,
  Z_SUD
} from '../carte/relief.js';
import { REGLAGES, VUE_3D } from '../etat.js';
import { fond3d } from './commun.js';
/** @type {(V: import('./commun.js').Morceaux) => void} */
export function installerDetails(V) {
  const { H, R, T, cam, ctl, draw3, img, layers, phone, sc, size } = V;
  Object.assign(V, { detail, moving });
  // ----- Zones détaillées : autour de l'endroit regardé, un morceau de relief habillé d'un fond plus fin
  // que le fond général. Elles reprennent exactement les points du relief (pas de décalage) et suivent la caméra.
  //  1. zone moyenne : plan ou photo IGN détaillés fournis avec l'appli (fond/*_h*.webp, 2,3 m par pixel, hors ligne) ;
  //  2. zone proche, de près seulement : tuiles IGN très détaillées (environ 0,85 m par pixel), chargées en ligne
  //     comme sur la carte 2D et gardées en cache par le service worker ; sans elles, la zone 1 reste visible.
  const cellX = (X_EST - X_OUEST) / (LARGEUR_RELIEF - 1),
    cellZ = (Z_SUD - Z_NORD) / (HAUTEUR_RELIEF - 1);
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
  /** @type {Map<string, Promise<HTMLImageElement | null>>} */
  const DT = new Map(); // tuiles déjà chargées (fournies avec l'appli et en ligne)
  V.dDead = false;
  /** Tuile, de (a, b) à (c, d) sur la carte ; p : son image en chargement, im : reçue, w : prise en ligne. @typedef {{ a: number, b: number, c: number, d: number, p: Promise<HTMLImageElement | null>, im?: HTMLImageElement | null, w?: number }} Tuile */
  /** @type {(i: number, j: number) => Promise<HTMLImageElement | null> | undefined} */
  const dTile = (i, j) => {
    const kk = fond3d + i + '_' + j;
    if (!DT.has(kk))
      DT.set(
        kk,
        chargerImage(`fond/${fond3d}_h${i}_${j}.webp`).catch(() => /** @type {null} */ (null))
      );
    return DT.get(kk);
  };
  /** @type {(x0: number, z0: number, x1: number, z1: number) => Tuile[]} */
  const hiTiles = (x0, z0, x1, z1) => {
    /** @type {Tuile[]} */
    const need = [];
    for (let i = 0; i < NB_TUILES_DETAIL_X; i++)
      for (let j = 0; j < NB_TUILES_DETAIL_Y; j++) {
        const [a, b] = projeter(LON_DETAIL + i * PAS_LON_DETAIL, LAT_DETAIL - j * PAS_LAT_DETAIL),
          [c, d] = projeter(LON_DETAIL + (i + 1) * PAS_LON_DETAIL, LAT_DETAIL - (j + 1) * PAS_LAT_DETAIL);
        if (c > x0 && a < x1 && d > z0 && b < z1) need.push({ a, b, c, d, p: dTile(i, j) });
      }
    return need;
  };
  const WZ = 17;
  /** @type {(L: 'plan' | 'ortho', x: number, y: number) => Promise<HTMLImageElement | null> | undefined} */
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
          i.src = urlTuileIgn(L, WZ, x, y);
        })
      );
    return DT.get(kk);
  };
  /** @type {(x0: number, z0: number, x1: number, z1: number) => Tuile[]} */
  const wTiles = (x0, z0, x1, z1) => {
    const L = fond3d === 'ortho' ? 'ortho' : 'plan',
      tx0 = lonVersTuile(x0 / METRES_PAR_LON + 6.85, WZ),
      tx1 = lonVersTuile(x1 / METRES_PAR_LON + 6.85, WZ),
      ty0 = latVersTuile(45.53 - z0 / METRES_PAR_LAT, WZ),
      ty1 = latVersTuile(45.53 - z1 / METRES_PAR_LAT, WZ);
    /** @type {Tuile[]} */
    const need = [];
    if ((tx1 - tx0 + 1) * (ty1 - ty0 + 1) > 100) return need;
    for (let x = tx0; x <= tx1; x++)
      for (let y = ty0; y <= ty1; y++) {
        const [a, b] = projeterExact(tuileVersLon(x, WZ), tuileVersLat(y, WZ)),
          [c, d] = projeterExact(tuileVersLon(x + 1, WZ), tuileVersLat(y + 1, WZ));
        need.push({ a, b, c, d, p: wTile(L, x, y), w: 1 });
      }
    return need;
  };
  // o : DS côté (unités de carte, 10 m), DPX taille de l'image, maxD distance de caméra au-delà de laquelle
  // la zone disparaît, off décalage de profondeur (devant la zone précédente), src tuiles à dessiner, ok() permise
  /** @type {(o: { DS: number, DPX: number, maxD: number, off: number, lw: number, ok: () => boolean, src: (x0: number, z0: number, x1: number, z1: number) => Tuile[] }) => any} */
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
    /** Centre de la zone affichée. @type {{ x: number, z: number } | null} */
    let DC = null;
    let dBusy = false,
      dWant = false;
    const hide = () => {
      if (dmesh.visible) {
        dmesh.visible = false;
        draw3();
      }
    };
    // f = true : redessiner même sans déplacement (itinéraire, sélection, fond ou calque soleil changés)
    function detail(f = false) {
      const t = V.FLY ? V.FLY.g : ctl.target;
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
    /** @type {(x: number, z: number) => Promise<void>} */
    async function dBuild(x, z) {
      dBusy = true;
      dWant = false;
      const c0 = Math.max(0, Math.min(LARGEUR_RELIEF - 1 - DNX, Math.round((x - X_OUEST) / cellX - DNX / 2))),
        r0 = Math.max(0, Math.min(HAUTEUR_RELIEF - 1 - DNZ, Math.round((z - Z_NORD) / cellZ - DNZ / 2))),
        x0 = X_OUEST + c0 * cellX,
        z0 = Z_NORD + r0 * cellZ,
        x1 = x0 + DNX * cellX,
        z1 = z0 + DNZ * cellZ,
        sx = DPX / (x1 - x0),
        sz = DPX / (z1 - z0);
      const need = o.src(x0, z0, x1, z1);
      for (const t of need) t.im = await t.p;
      if (V.dDead) return;
      // zone proche sans aucune tuile en ligne (hors réseau, rien en cache) : inutile, la zone moyenne suffit
      if (need.some(t => t.w) && !need.some(t => t.w && t.im)) {
        dBusy = false;
        DC = null;
        hide();
        return;
      }
      const im = VUE_3D ? VUE_3D.img : img;
      dcx.globalCompositeOperation = 'source-over';
      dcx.globalAlpha = 1;
      dcx.clearRect(0, 0, DPX, DPX);
      // fond général d'abord (au cas où une tuile manque), puis les tuiles détaillées
      dcx.drawImage(
        im,
        ((x0 - X_OUEST) / (X_EST - X_OUEST)) * im.width,
        ((z0 - Z_NORD) / (Z_SUD - Z_NORD)) * im.height,
        ((x1 - x0) / (X_EST - X_OUEST)) * im.width,
        ((z1 - z0) / (Z_SUD - Z_NORD)) * im.height,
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
        P.setY(i, (H[(r0 + row) * LARGEUR_RELIEF + c0 + col] / 100) * EXAGERATION + 0.05 * o.off);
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
      ok: () => EN_LIGNE_HTTPS && !V.FLY && !(REGLAGES && REGLAGES.eco),
      src: (/** @type {number} */ x0, /** @type {number} */ z0, /** @type {number} */ x1, /** @type {number} */ z1) => {
        const w = wTiles(x0, z0, x1, z1),
          keep = new Set(w.map(t => t.p));
        // n'en garder en mémoire que les tuiles en ligne de la zone actuelle
        for (const [kk, v] of DT) if (kk.includes('/') && !keep.has(v)) DT.delete(kk);
        return [...hiTiles(x0, z0, x1, z1), ...w];
      }
    });
  function detail(f = false) {
    P1.detail(f);
    P2.detail(f);
  }
  // ----- Résolution qui s'adapte : un peu moins fine pendant les mouvements (fluide), nette à l'arrêt
  const PR_HI = Math.min(devicePixelRatio, 2),
    PR_LO = Math.min(devicePixelRatio, 1.25);
  V.prT = 0;
  let dT = 0;
  /** @type {(v: number) => void} */
  function setPR(v) {
    if (R.getPixelRatio() === v) return;
    R.setPixelRatio(v);
    size();
  }
  /** @type {(on: boolean) => void} */
  function moving(on) {
    clearTimeout(V.prT);
    if (on) setPR(PR_LO);
    else V.prT = setTimeout(() => setPR(PR_HI), 250);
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
  Object.assign(V, { DT, P1, P2 });
}
