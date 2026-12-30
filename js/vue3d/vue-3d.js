// @ts-check
/*
 * Vue 3D du domaine avec three.js (relief.png comme carte d'altitude, fond IGN plaqué dessus) : ouverture,
 * fermeture et boutons. La scène elle-même est montée par monter3d, morceau par morceau (scene.js, calques.js,
 * rendu.js, panorama.js, toucher.js, survol.js, details.js).
 * La 3D est créée à l'ouverture et entièrement libérée à la fermeture (fermer3d) : elle occupe plus de
 * 100 Mo, et sur iPhone une appli trop gourmande est rechargée par Safari, ce qui coupe le suivi GPS.
 */
import { noterErreur } from '../base/erreurs.js';
import { $, avertir } from '../base/outils.js';
import { ecrire, lire, supprimer } from '../base/stockage.js';
import { centreVue, versCarte } from '../carte/deplacement.js';
import { fermerFiche } from '../carte/panneau.js';
import { chargerAltitudes, chargerImage } from '../carte/relief.js';
import { changerVUE_3D, fondCarte, MA_POSITION, VUE_3D } from '../etat.js';
import { installerCalques } from './calques.js';
import {
  changerCamera3dGardee,
  changerChargement3d,
  changerFond3d,
  changerVITESSE_SURVOL,
  chargement3d,
  CLE_3D_OUVERTE,
  CLE_QUALITE_3D,
  fond3d,
  message3d,
  texteVitesseSurvol,
  VITESSE_SURVOL
} from './commun.js';
import { installerDetails } from './details.js';
import { installerPanorama } from './panorama.js';
import { installerRendu } from './rendu.js';
import { installerScene } from './scene.js';
import { installerSurvol } from './survol.js';
import { installerToucher } from './toucher.js';
/* ================= Vue 3D ================= */
// la 3D était ouverte quand l'appli s'est arrêtée net : version légère désormais (voir CLE_3D_OUVERTE)
if (lire(CLE_3D_OUVERTE, 0)) {
  ecrire(CLE_QUALITE_3D, 'low');
  supprimer(CLE_3D_OUVERTE);
}
document.addEventListener('visibilitychange', () => {
  // en arrière-plan, iOS peut fermer l'appli sans que la 3D y soit pour quelque chose
  if (document.hidden) supprimer(CLE_3D_OUVERTE);
  else if (VUE_3D) ecrire(CLE_3D_OUVERTE, 1);
});
export async function ouvrir3d() {
  $('#v3d').classList.add('on');
  fermerFiche();
  $('#lay').classList.remove('on');
  if (!fond3d) changerFond3d(fondCarte === 'ortho' ? 'ortho' : 'plan');
  $('#bg3d').textContent = fond3d === 'plan' ? 'Fond de carte : IGN' : 'Fond de carte : Photo';
  if (VUE_3D) {
    VUE_3D.paint();
    VUE_3D.size();
    return;
  }
  if (chargement3d) return chargement3d;
  changerChargement3d(charger3d());
  return chargement3d;
}
// chargement de three.js, du relief et du fond, puis création de la scène
async function charger3d() {
  try {
    message3d('Chargement de la 3D…');
    // three.js n'est chargé qu'ici, à la première ouverture (550 Ko) : voir tools/vendor.mjs
    const T = await import('../../vendor/three.js');
    message3d('Chargement du relief IGN…');
    const [H, img] = await Promise.all([chargerAltitudes(), chargerImage(`fond/${fond3d}_3d.webp`)]);
    // fermée pendant le chargement : on ne crée rien
    if (!$('#v3d').classList.contains('on')) return message3d('');
    monter3d(T, H, img);
    ecrire(CLE_3D_OUVERTE, 1);
    message3d('');
    if (!lire('tvi3.tip3d', 0)) {
      ecrire('tvi3.tip3d', 1);
      avertir('Touchez une piste, une remontée ou le relief pour sa fiche');
    }
  } catch (e) {
    noterErreur('3D : ' + (e?.message || e), 'vue-3d.js', true);
    message3d("La 3D n'a pas pu se charger sur cet appareil.");
  } finally {
    changerChargement3d(null);
  }
}
// Fermeture de la 3D : tout est rendu au téléphone (mémoire graphique, image du fond, écouteurs)
export function fermer3d() {
  if (VUE_3D) {
    if (VUE_3D.pano_on) VUE_3D.panoOff();
    VUE_3D.dispose();
    changerVUE_3D(null);
  }
  supprimer(CLE_3D_OUVERTE);
  fermerFiche();
  $('#v3d').classList.remove('on');
}
/** T : three.js ; H : altitudes ; img : fond. @type {(T: any, H: Uint16Array, img: HTMLImageElement) => void} */
export function monter3d(T, H, img) {
  // la 3D est montée morceau par morceau (un fichier chacun dans js/vue3d/) : chacun range dans V ce dont
  // les suivants ont besoin (scène, caméra, fonctions…)
  /** @type {import('./commun.js').Morceaux} */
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
  changerVUE_3D({
    img,
    paint,
    size,
    setImg(/** @type {HTMLImageElement} */ i) {
      this.img = i;
      paint();
    },
    me(/** @type {number} */ x, /** @type {number} */ y) {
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
      changerCamera3dGardee({ t: ctl.target.toArray(), c: cam.position.toArray() });
      ac.abort();
      ro.disconnect();
      if (V.qd) cancelAnimationFrame(V.qd);
      ctl.dispose();
      sc.traverse((/** @type {any} */ o) => {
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
  if (MA_POSITION) VUE_3D.me(MA_POSITION.x, MA_POSITION.y);
}
// depuis le bandeau de l'itinéraire (carte 2D) : ouvre la 3D et lance le survol
// Vue 3D : boutons d'ouverture, de vol et de panorama (posés une fois par initialiserVue3d(), appelée par js/main.js)
export function initialiserVue3d() {
  $('#b3d').onclick = ouvrir3d;
  $('#fly3d').onclick = () => VUE_3D && VUE_3D.fly();
  $('#flyX').onclick = () => VUE_3D && VUE_3D.flyStop();
  $('#flyS').onclick = () => {
    changerVITESSE_SURVOL(VITESSE_SURVOL >= 4 ? 1 : VITESSE_SURVOL * 2);
    texteVitesseSurvol();
  };
  $('#bannerFly').onclick = async () => {
    await ouvrir3d();
    if (VUE_3D) VUE_3D.fly();
  };
  $('#x3d').onclick = fermer3d;
  $('#pano3d').onclick = () => {
    if (!VUE_3D) return;
    if (MA_POSITION) VUE_3D.pano(MA_POSITION.x, MA_POSITION.y, 'Vue depuis ma position');
    else {
      const c = centreVue();
      const m = versCarte(c.x, c.y);
      VUE_3D.pano(m.x, m.y, 'Vue depuis le centre de la carte 2D');
    }
  };
  $('#panoX').onclick = () => VUE_3D && VUE_3D.panoOff();
  $('#panoC').onclick = () => VUE_3D && VUE_3D.compass();
  $('#bg3d').onclick = async () => {
    if (!VUE_3D) return;
    const voulu = fond3d === 'plan' ? 'ortho' : 'plan',
      vue = VUE_3D;
    $('#bg3d').disabled = true;
    message3d('Chargement…');
    try {
      const img = await chargerImage(`fond/${voulu}_3d.webp`);
      // fermée pendant le chargement : rien à repeindre
      if (VUE_3D === vue) {
        changerFond3d(voulu);
        $('#bg3d').textContent = voulu === 'plan' ? 'Fond de carte : IGN' : 'Fond de carte : Photo';
        vue.setImg(img);
      }
    } catch (e) {
      avertir('Ce fond de carte n’a pas pu se charger : réessayez avec du réseau');
    }
    $('#bg3d').disabled = false;
    message3d('');
  };
}
