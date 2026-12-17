/*
 * Vue 3D — Scène 3D : moteur de rendu, ciel, relief, lumière du soleil, altitude d'un point (hAt).
 * Appelé une fois par monter3d (vue-3d.js) à l'ouverture : V contient ce que les morceaux précédents ont créé
 * (scène, caméra…), et reçoit ce que celui-ci partage avec les suivants.
 */
import { $ } from '../base/outils.js';
import { lire } from '../base/stockage.js';
import { aujourdhui, minutesMaintenant } from '../base/temps.js';
import { EXAGERATION, HAUTEUR_RELIEF, LARGEUR_RELIEF, X_EST, X_OUEST, Z_NORD, Z_SUD } from '../carte/relief.js';
import { HEURE_SOLEIL } from '../etat.js';
import { positionSoleil } from '../logique/soleil.js';
import { CLE_QUALITE_3D } from './commun.js';
export function installerScene(V) {
  const { H, T } = V;
  Object.assign(V, { sunLight });
  const cv = $('#c3d');
  // tous les écouteurs de la 3D sont retirés d'un coup à la fermeture (ac.abort())
  const ac = new AbortController(),
    on = (el, ev, f) => el.addEventListener(ev, f, { signal: ac.signal });
  const R = new T.WebGLRenderer({ canvas: cv, antialias: true });
  R.setPixelRatio(Math.min(devicePixelRatio, 2));
  // Couleurs comme avec three.js 0.128 (pour lequel les teintes du relief ont été réglées) : sans gestion des
  // couleurs, les couleurs des images et des matériaux arrivent telles quelles à l'écran
  T.ColorManagement.enabled = false;
  R.outputColorSpace = T.LinearSRGBColorSpace;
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
  const geo = new T.PlaneGeometry(X_EST - X_OUEST, Z_SUD - Z_NORD, LARGEUR_RELIEF - 1, HAUTEUR_RELIEF - 1);
  geo.rotateX(-Math.PI / 2);
  geo.translate((X_OUEST + X_EST) / 2, 0, (Z_NORD + Z_SUD) / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setY(i, (H[i] / 100) * EXAGERATION);
  geo.computeVertexNormals();
  // fond de 3072 px sur téléphone (environ 70 Mo avec sa copie) au lieu de 4096 : net sans trop de mémoire ;
  // si la 3D a fait planter l'appli la fois précédente (Q3_LOW), on revient à 2048 (environ 30 Mo)
  const phone = matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 700;
  const maxT = Math.min(
    phone ? (lire(CLE_QUALITE_3D, '') === 'low' ? 2048 : 3072) : 4096,
    R.capabilities.maxTextureSize
  );
  const TW = maxT,
    TH = Math.round((maxT * (Z_SUD - Z_NORD)) / (X_EST - X_OUEST));
  const tc = document.createElement('canvas');
  tc.width = TW;
  tc.height = TH;
  const cx = tc.getContext('2d');
  const tex = new T.CanvasTexture(tc);
  tex.anisotropy = R.capabilities.getMaxAnisotropy();
  sc.add(new T.Mesh(geo, new T.MeshLambertMaterial({ map: tex })));
  // intensités × π : depuis three.js 0.155 l'éclairage suit les unités physiques (même rendu qu'avant)
  sc.add(new T.HemisphereLight(0xffffff, 0x8899aa, 0.75 * Math.PI));
  const sun = new T.DirectionalLight(0xffffff, 0.55 * Math.PI);
  sc.add(sun);
  // lumière placée comme le vrai soleil, à l'heure du calque soleil s'il est affiché, sinon maintenant
  function sunLight() {
    const m = HEURE_SOLEIL !== null ? HEURE_SOLEIL : Math.min(Math.max(minutesMaintenant(), 540), 1020),
      [az, el] = positionSoleil(aujourdhui(), m);
    const h = Math.max(el, 8) * (Math.PI / 180),
      a = az * (Math.PI / 180);
    sun.position.set(Math.sin(a) * Math.cos(h), Math.sin(h), -Math.cos(a) * Math.cos(h));
  }
  sunLight();
  const hAt = (x, z) => {
    const c = Math.max(0, Math.min(LARGEUR_RELIEF - 1.001, ((x - X_OUEST) / (X_EST - X_OUEST)) * (LARGEUR_RELIEF - 1))),
      r = Math.max(0, Math.min(HAUTEUR_RELIEF - 1.001, ((z - Z_NORD) / (Z_SUD - Z_NORD)) * (HAUTEUR_RELIEF - 1)));
    const c0 = c | 0,
      r0 = r | 0,
      fc = c - c0,
      fr = r - r0,
      g = (a, b) => (H[b * LARGEUR_RELIEF + a] / 100) * EXAGERATION;
    return (
      g(c0, r0) * (1 - fc) * (1 - fr) +
      g(c0 + 1, r0) * fc * (1 - fr) +
      g(c0, r0 + 1) * (1 - fc) * fr +
      g(c0 + 1, r0 + 1) * fc * fr
    );
  };
  Object.assign(V, { R, TH, TW, ac, cam, cv, cx, hAt, on, phone, sc, tc, tex });
}
