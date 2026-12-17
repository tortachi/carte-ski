/*
 * Vue 3D — Zoom : tuiles IGN plus détaillées plaquées sur le relief autour du centre de la vue.
 * Appelé une fois par init3d (vue-3d.js) à l'ouverture : V contient ce que les morceaux précédents ont créé
 * (scène, caméra…), et reçoit ce que celui-ci partage avec les suivants.
 */
import { KX, KY, PRJ } from '../base/constantes.js';
import { HOSTED } from '../base/outils.js';
import { HD, HDL, HL0, HLA, HX, HY, la2t, lo2t, PRJf, t2la, t2lo, wURL } from '../carte/fonds.js';
import { EX, GH, GW, loadImg, XE, XW, ZN, ZS } from '../carte/relief.js';
import { ST, T3 } from '../etat.js';
import { mode3 } from './commun.js';
export function installerDetails(V) {
  const { H, R, T, cam, ctl, draw3, img, layers, phone, sc, size } = V;
  Object.assign(V, { detail, moving });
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
  V.dDead = false;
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
      if (V.dDead) return;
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
      ok: () => HOSTED && !V.FLY && !(ST && ST.eco),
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
  V.prT = 0;
  let dT = 0;
  function setPR(v) {
    if (R.getPixelRatio() === v) return;
    R.setPixelRatio(v);
    size();
  }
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
