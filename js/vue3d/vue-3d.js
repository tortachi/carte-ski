/*
 * Vue 3D du domaine avec three.js (relief.png comme carte d'altitude, fond IGN plaqué dessus) : ouverture,
 * fermeture et boutons. La scène elle-même est montée par init3d, morceau par morceau (scene.js, calques.js,
 * rendu.js, panorama.js, toucher.js, survol.js, details.js).
 * La 3D est créée à l'ouverture et entièrement libérée à la fermeture (close3d) : elle occupe plus de
 * 100 Mo, et sur iPhone une appli trop gourmande est rechargée par Safari, ce qui coupe le suivi GPS.
 */
import { $, toast } from '../base/outils.js';
import { load, save, supprimer } from '../base/stockage.js';
import { k, tx, ty, zc } from '../carte/deplacement.js';
import { fermerFiche } from '../carte/panneau.js';
import { loadHeights, loadImg } from '../carte/relief.js';
import { bgMode, ME, setT3, T3 } from '../etat.js';
import { installerCalques } from './calques.js';
import {
  FLY_SPEED,
  flySpeedLbl,
  mode3,
  msg3,
  Q3_KEY,
  Q3_RUN,
  setFLY_SPEED,
  setMode3,
  setT3P,
  setV3,
  T3P
} from './commun.js';
import { installerDetails } from './details.js';
import { installerPanorama } from './panorama.js';
import { installerRendu } from './rendu.js';
import { installerScene } from './scene.js';
import { installerSurvol } from './survol.js';
import { installerToucher } from './toucher.js';
/* ================= Vue 3D ================= */
// la 3D était ouverte quand l'appli s'est arrêtée net : version légère désormais (voir Q3_RUN)
if (load(Q3_RUN, 0)) {
  save(Q3_KEY, 'low');
  supprimer(Q3_RUN);
}
document.addEventListener('visibilitychange', () => {
  // en arrière-plan, iOS peut fermer l'appli sans que la 3D y soit pour quelque chose
  if (document.hidden) supprimer(Q3_RUN);
  else if (T3) save(Q3_RUN, 1);
});
export async function open3d() {
  $('#v3d').classList.add('on');
  fermerFiche();
  $('#lay').classList.remove('on');
  if (!mode3) setMode3(bgMode === 'ortho' ? 'ortho' : 'plan');
  $('#bg3d').textContent = mode3 === 'plan' ? 'Fond : Plan IGN' : 'Fond : Photo';
  if (T3) {
    T3.paint();
    T3.size();
    return;
  }
  if (T3P) return T3P;
  setT3P(charger3d());
  return T3P;
}
// chargement de three.js, du relief et du fond, puis création de la scène
async function charger3d() {
  try {
    msg3('Chargement de la 3D…');
    // three.js n'est chargé qu'ici, à la première ouverture (550 Ko) : voir tools/vendor.mjs
    const T = await import('../../vendor/three.js');
    msg3('Chargement du relief IGN…');
    const [H, img] = await Promise.all([loadHeights(), loadImg(`fond/${mode3}_3d.webp`)]);
    // fermée pendant le chargement : on ne crée rien
    if (!$('#v3d').classList.contains('on')) return msg3('');
    init3d(T, H, img);
    save(Q3_RUN, 1);
    msg3('');
    if (!load('tvi3.tip3d', 0)) {
      save('tvi3.tip3d', 1);
      toast('Touchez une piste, une remontée ou le relief pour sa fiche');
    }
  } catch (e) {
    msg3("La 3D n'a pas pu se charger sur cet appareil.");
  } finally {
    setT3P(null);
  }
}
// Fermeture de la 3D : tout est rendu au téléphone (mémoire graphique, image du fond, écouteurs)
export function close3d() {
  if (T3) {
    if (T3.pano_on) T3.panoOff();
    T3.dispose();
    setT3(null);
  }
  supprimer(Q3_RUN);
  fermerFiche();
  $('#v3d').classList.remove('on');
}
export function init3d(T, H, img) {
  // la 3D est montée morceau par morceau (un fichier chacun dans js/vue3d/) : chacun range dans V ce dont
  // les suivants ont besoin (scène, caméra, fonctions…)
  const V = { T, H, img };
  installerScene(V);
  installerCalques(V);
  installerRendu(V);
  installerPanorama(V);
  installerToucher(V);
  installerSurvol(V);
  installerDetails(V);
  const {
    DT,
    P1,
    P2,
    R,
    ac,
    cam,
    compass,
    ctl,
    cv,
    draw3,
    flyStart,
    flyStop,
    hAt,
    meM,
    paint,
    pano,
    panoOff,
    ro,
    sc,
    select,
    size,
    tc,
    tex
  } = V;
  setT3({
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
      return !!V.PANO;
    },
    lbP: () => (V.PANO ? V.PANO.lb : null),
    select,
    get sel() {
      return V.SEL;
    },
    dispose() {
      if (V.FLY) flyStop();
      V.dDead = true;
      clearTimeout(V.prT);
      P1.dispose();
      P2.dispose();
      DT.clear();
      setV3({ t: ctl.target.toArray(), c: cam.position.toArray() });
      ac.abort();
      ro.disconnect();
      if (V.qd) cancelAnimationFrame(V.qd);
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
  });
  paint();
  size();
  if (ME) T3.me(ME.x, ME.y);
}
$('#b3d').onclick = open3d;
$('#fly3d').onclick = () => T3 && T3.fly();
$('#flyX').onclick = () => T3 && T3.flyStop();
$('#flyS').onclick = () => {
  setFLY_SPEED(FLY_SPEED >= 4 ? 1 : FLY_SPEED * 2);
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
  setMode3(mode3 === 'plan' ? 'ortho' : 'plan');
  $('#bg3d').textContent = mode3 === 'plan' ? 'Fond : Plan IGN' : 'Fond : Photo';
  msg3('Chargement…');
  try {
    T3.setImg(await loadImg(`fond/${mode3}_3d.webp`));
  } catch (e) {}
  msg3('');
};
