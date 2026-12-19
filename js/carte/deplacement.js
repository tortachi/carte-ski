/*
 * Carte 2D : zoom, déplacement au doigt ou à la souris, taille des étiquettes, toucher la carte, ajout d'un
 * point perso.
 */
import { ecouter, signaler } from '../base/evenements.js';
import { $, calqueCarte, carteSvg, EN_LIGNE_HTTPS, nomSur } from '../base/outils.js';
import {
  CARTE_HAUTEUR,
  CARTE_LARGEUR,
  CARTE_X,
  CENTRE_X,
  CENTRE_Y,
  enregistrerChoix,
  GRAND_ECRAN,
  mesPoints
} from '../etat.js';
import { fermerFiche, ouvrirFiche } from './panneau.js';
/* ================= Zoom, déplacement, étiquettes ================= */
export let zoom = 1,
  decalX = 0,
  decalY = 0,
  imageDemandee = 0,
  minuterieDeplacement = 0;
export const unite = () =>
  Math.max(CARTE_LARGEUR / (carteSvg.clientWidth || 1), CARTE_HAUTEUR / (carteSvg.clientHeight || 1));
export function ajusterIcones() {
  const s = `scale(${(unite() / zoom).toFixed(4)})`;
  calqueCarte.querySelectorAll('.ic').forEach(e => e.setAttribute('transform', s));
}
// Taille des étiquettes selon le zoom : variables CSS posées sur la carte (CSSOM, permis par la CSP ; une
// feuille <style> écrite par le script serait refusée sans 'unsafe-inline'). Règles dans css/carte.css (.lbl).
export function ajusterTextes() {
  const u = unite() / zoom;
  const f = carteSvg.classList.contains('photo') ? 1.6 : 1;
  carteSvg.style.setProperty('--lf', (12 * u).toFixed(3) + 'px');
  carteSvg.style.setProperty('--ls', (3.5 * u * f).toFixed(3) + 'px');
  carteSvg.style.setProperty('--lfv', (17 * u).toFixed(3) + 'px');
  carteSvg.style.setProperty('--lsv', (4 * u * f).toFixed(3) + 'px');
}
export const appliquerVue = () => {
  calqueCarte.setAttribute('transform', `translate(${decalX} ${decalY}) scale(${zoom})`);
  if (!imageDemandee)
    imageDemandee = requestAnimationFrame(() => {
      imageDemandee = 0;
      carteSvg.classList.toggle('k3', zoom >= 3.2 && zoom < 7);
      carteSvg.classList.toggle('k4', zoom >= 7);
      ajusterIcones();
      ajusterTextes();
    });
  clearTimeout(minuterieDeplacement);
  minuterieDeplacement = setTimeout(() => {
    signaler('carte-bougee');
  }, 120);
};
export const versSvg = (cx, cy) => {
  const pt = carteSvg.createSVGPoint();
  pt.x = cx;
  pt.y = cy;
  return pt.matrixTransform(carteSvg.getScreenCTM().inverse());
};
export let carteBougee = 0;
const zoomerEn = (px, py, f) => {
  const nk = Math.min(EN_LIGNE_HTTPS ? 40 : 14, Math.max(0.8, zoom * f));
  decalX = px - ((px - decalX) * nk) / zoom;
  decalY = py - ((py - decalY) * nk) / zoom;
  zoom = nk;
  appliquerVue();
};
const toutVoir = () => {
  zoom = 1;
  decalX = 0;
  decalY = 0;
  appliquerVue();
};
export const centrerSur = (x, y, z = 4.5) => {
  zoom = z;
  decalX = CENTRE_X - x * zoom;
  decalY = CENTRE_Y - y * zoom;
  appliquerVue();
};
// Suit la position GPS : la carte ne bouge que si le point sort du quart central de l'écran. Recentrer à chaque
// fix relançait tout le dessin de la carte (étiquettes, tuiles, flèches) toutes les 1 à 3 s, même sans mouvement.
export function suivreSurCarte(x, y) {
  const niveau = Math.max(zoom, 5),
    dedans =
      niveau === zoom &&
      Math.abs(x * zoom + decalX - CENTRE_X) < CARTE_LARGEUR / 4 &&
      Math.abs(y * zoom + decalY - CENTRE_Y) < CARTE_HAUTEUR / 4;
  if (!dedans) centrerSur(x, y, niveau);
}
export function cadrer(a, b, c, d) {
  const z = Math.min(9, 0.8 * Math.min(CARTE_LARGEUR / Math.max(c - a, 30), CARTE_HAUTEUR / Math.max(d - b, 30)));
  centrerSur((a + c) / 2, (b + d) / 2, z);
}
const doigts = new Map();
export let debutGeste = null,
  cibleAppui = null,
  deplacementGeste = 0,
  pincement = null;
carteSvg.addEventListener('pointerdown', e => {
  doigts.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (doigts.size === 1) {
    debutGeste = { x: e.clientX, y: e.clientY, tx: decalX, ty: decalY };
    cibleAppui = e.target;
    deplacementGeste = 0;
  } else if (doigts.size === 2) {
    const [a, b] = [...doigts.values()];
    pincement = { d: Math.hypot(a.x - b.x, a.y - b.y), k: zoom };
  }
});
window.addEventListener('pointermove', e => {
  if (!doigts.has(e.pointerId)) return;
  doigts.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (doigts.size === 2 && pincement) {
    const [a, b] = [...doigts.values()];
    const d = Math.hypot(a.x - b.x, a.y - b.y);
    const m = versSvg((a.x + b.x) / 2, (a.y + b.y) / 2);
    zoomerEn(m.x, m.y, (pincement.k * d) / pincement.d / zoom);
    deplacementGeste = 99;
    carteBougee = Date.now();
  } else if (doigts.size === 1 && debutGeste) {
    deplacementGeste = Math.max(deplacementGeste, Math.hypot(e.clientX - debutGeste.x, e.clientY - debutGeste.y));
    if (deplacementGeste > 6) {
      carteBougee = Date.now();
      const p0 = versSvg(debutGeste.x, debutGeste.y),
        p1 = versSvg(e.clientX, e.clientY);
      decalX = debutGeste.tx + p1.x - p0.x;
      decalY = debutGeste.ty + p1.y - p0.y;
      appliquerVue();
    }
  }
});
const relacher = e => {
  if (!doigts.has(e.pointerId)) return;
  doigts.delete(e.pointerId);
  if (doigts.size < 2) pincement = null;
  if (doigts.size === 0) {
    if (deplacementGeste <= 6 && debutGeste) toucher(e);
    debutGeste = null;
  } else {
    const r = [...doigts.values()][0];
    debutGeste = { x: r.x, y: r.y, tx: decalX, ty: decalY };
    deplacementGeste = 99;
  }
};
window.addEventListener('pointerup', relacher);
window.addEventListener('pointercancel', e => {
  doigts.delete(e.pointerId);
  debutGeste = null;
  pincement = null;
});
carteSvg.addEventListener(
  'wheel',
  e => {
    e.preventDefault();
    const p = versSvg(e.clientX, e.clientY);
    zoomerEn(p.x, p.y, e.deltaY < 0 ? 1.2 : 1 / 1.2);
  },
  { passive: false }
);
export const centreVue = () => {
  const r = carteSvg.getBoundingClientRect();
  return versSvg(r.left + r.width / 2, r.top + r.height / 2);
};
$('#zin').onclick = () => {
  const c = centreVue();
  zoomerEn(c.x, c.y, 1.6);
};
$('#zout').onclick = () => {
  const c = centreVue();
  zoomerEn(c.x, c.y, 1 / 1.6);
};
$('#zfit').onclick = toutVoir;
// au clavier : flèches pour se déplacer (un sixième d'écran), + et − pour zoomer, 0 pour tout voir
carteSvg.addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const pas = (carteSvg.clientWidth / 6) * unite(),
    actions = {
      ArrowLeft: () => (decalX += pas),
      ArrowRight: () => (decalX -= pas),
      ArrowUp: () => (decalY += pas),
      ArrowDown: () => (decalY -= pas),
      '+': () => $('#zin').click(),
      '=': () => $('#zin').click(),
      '-': () => $('#zout').click(),
      0: toutVoir
    };
  if (!actions[e.key]) return;
  e.preventDefault();
  actions[e.key]();
  if (e.key.startsWith('Arrow')) appliquerVue();
});
new ResizeObserver(() => {
  if (CARTE_X !== undefined) appliquerVue();
}).observe(carteSvg);

export let modeAjout = false,
  pointEnAttente = null,
  modeChoix = null;
function pointCarte(e) {
  const p = versSvg(e.clientX, e.clientY);
  return { x: +((p.x - decalX) / zoom).toFixed(1), y: +((p.y - decalY) / zoom).toFixed(1) };
}
export function toucher(e) {
  if (modeChoix) {
    const w = pointCarte(e);
    signaler('lieu-choisi', modeChoix, w.x, w.y);
    return;
  }
  if (modeAjout) {
    pointEnAttente = pointCarte(e);
    $('#pName').value = '';
    $('#dlgAdd').classList.add('on');
    $('#pName').focus();
    return;
  }
  $('#lay').classList.remove('on');
  if (cibleAppui && cibleAppui.closest && cibleAppui.closest('#gMe')) {
    ouvrirFiche('me');
    return;
  }
  const g = cibleAppui && cibleAppui.closest && cibleAppui.closest('[data-id]');
  if (g) ouvrirFiche(g.dataset.id);
  else fermerFiche();
}
const changerModeAjout = v => {
  modeAjout = v;
  $('#addBtn').setAttribute('aria-pressed', v);
  $('#addBtn').textContent = v ? 'Touchez la carte…' : '+ Mon point';
};
$('#addBtn').onclick = () => {
  changerModeAjout(!modeAjout);
  fermerFiche();
};
$('#fAdd').addEventListener('submit', e => {
  e.preventDefault();
  const n = nomSur($('#pName').value, 40, '');
  if (!n || !pointEnAttente) return;
  mesPoints.push({
    id: 'm' + Date.now(),
    n,
    t: $('#pType').value,
    x: pointEnAttente.x,
    y: pointEnAttente.y,
    own: 1,
    ts: new Date().toLocaleDateString('fr-FR')
  });
  enregistrerChoix();
  signaler('mes-points');
  $('#dlgAdd').classList.remove('on');
  changerModeAjout(false);
});
$('#pCancel').onclick = () => $('#dlgAdd').classList.remove('on');

// modifiées depuis d'autres fichiers (un import ne peut pas être réaffecté)
export const changerModeChoix = v => (modeChoix = v);
export const changerDecalY = v => (decalY = v);
// en quittant la carte (téléphone) : fin du choix d'un lieu ; en y revenant : recadrer
ecouter('ecran', (pv, v) => {
  const wide = GRAND_ECRAN.matches;
  if (v !== 'vMap' && !wide) {
    modeChoix = null;
    $('#pickhint').classList.remove('on');
  }
  if ((v === 'vMap' || wide) && CARTE_X !== undefined) appliquerVue();
});
