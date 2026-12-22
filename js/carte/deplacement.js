/*
 * Carte 2D : zoom, rotation, déplacement au doigt ou à la souris, taille des étiquettes, toucher la carte, ajout
 * d'un point perso.
 */
import { CADRE_GEO, projeter } from '../base/constantes.js';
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
/* ================= Zoom, rotation, déplacement, étiquettes ================= */
// La carte tourne autour du centre de la vue (CENTRE_X, CENTRE_Y) : le centre reste donc fixe à l'écran.
// Le point de la carte (x, y) est à l'écran en CENTRE + tourner(decal + zoom × (x, y) − CENTRE).
export let zoom = 1,
  decalX = 0,
  decalY = 0,
  rotation = 0, // degrés, sens horaire à l'écran ; 0 = nord en haut
  imageDemandee = 0,
  minuterieDeplacement = 0;
export const unite = () =>
  Math.max(CARTE_LARGEUR / (carteSvg.clientWidth || 1), CARTE_HAUTEUR / (carteSvg.clientHeight || 1));
// vecteur tourné de la rotation de la carte (inverse = true : dans le sens inverse, de l'écran vers la carte)
const tourner = (x, y, inverse) => {
  const a = ((inverse ? -rotation : rotation) * Math.PI) / 180,
    c = Math.cos(a),
    s = Math.sin(a);
  return [x * c - y * s, x * s + y * c];
};
const centreX = () => CENTRE_X || 0,
  centreY = () => CENTRE_Y || 0;
export function ajusterIcones() {
  // icônes et étiquettes gardent le sens du téléphone : elles sont contre-tournées de la rotation de la carte
  const s = `scale(${(unite() / zoom).toFixed(4)})`,
    a = (-rotation).toFixed(2);
  calqueCarte.querySelectorAll('.ic').forEach(e => e.setAttribute('transform', `rotate(${a}) ${s}`));
  // les étiquettes ne dépendent que de la rotation : rien à réécrire pendant un zoom
  const etiquettes = $('#gLab');
  if (!etiquettes || etiquettes.dataset.rotation === a) return;
  etiquettes.dataset.rotation = a;
  etiquettes
    .querySelectorAll('text')
    .forEach(t => t.setAttribute('transform', `rotate(${a} ${t.getAttribute('x')} ${t.getAttribute('y')})`));
}
// Taille des étiquettes selon le zoom : variables CSS (CSSOM, permis par la CSP ; une feuille <style> écrite par
// le script serait refusée sans 'unsafe-inline'). Règles dans css/carte.css (.lbl). Posées sur le seul groupe des
// étiquettes : sur la carte entière, le navigateur recalculait le style de ses 3 000 éléments à chaque image du zoom.
export function ajusterTextes() {
  const etiquettes = $('#gLab');
  if (!etiquettes) return;
  const u = unite() / zoom;
  const f = carteSvg.classList.contains('photo') ? 1.6 : 1;
  etiquettes.style.setProperty('--lf', (12 * u).toFixed(3) + 'px');
  etiquettes.style.setProperty('--ls', (3.5 * u * f).toFixed(3) + 'px');
  etiquettes.style.setProperty('--lfv', (17 * u).toFixed(3) + 'px');
  etiquettes.style.setProperty('--lsv', (4 * u * f).toFixed(3) + 'px');
}
// Taille et sens des icônes et des étiquettes. Un simple déplacement n'y change rien : rien à réécrire. Pendant un
// zoom, la taille avance par paliers de 6 % (invisible à l'œil, deux fois moins de travail) ; exacte = à l'arrêt.
let echelleReglee = 0,
  rotationReglee = 0;
function reglerEchelle(exacte) {
  const u = unite() / zoom,
    ecart = Math.abs(u / echelleReglee - 1);
  if (rotation === rotationReglee && (exacte ? !ecart : ecart < 0.06)) return;
  echelleReglee = u;
  rotationReglee = rotation;
  ajusterIcones();
  ajusterTextes();
}
export const appliquerVue = () => {
  calqueCarte.setAttribute(
    'transform',
    `rotate(${rotation.toFixed(2)} ${centreX()} ${centreY()}) translate(${decalX} ${decalY}) scale(${zoom})`
  );
  if (!imageDemandee)
    imageDemandee = requestAnimationFrame(() => {
      imageDemandee = 0;
      carteSvg.classList.toggle('k3', zoom >= 3.2 && zoom < 7);
      carteSvg.classList.toggle('k4', zoom >= 7);
      reglerEchelle(false);
    });
  // la boussole suit la rotation sans attendre la fin du déplacement
  signaler('carte-vue');
  clearTimeout(minuterieDeplacement);
  minuterieDeplacement = setTimeout(() => {
    reglerEchelle(true);
    signaler('carte-bougee');
  }, 120);
};
export const versSvg = (cx, cy) => {
  const pt = carteSvg.createSVGPoint();
  pt.x = cx;
  pt.y = cy;
  return pt.matrixTransform(carteSvg.getScreenCTM().inverse());
};
// point de la vue (coordonnées SVG, comme versSvg) → point de la carte (coordonnées des données)
export const versCarte = (sx, sy) => {
  const [rx, ry] = tourner(sx - centreX(), sy - centreY(), true);
  return { x: (centreX() + rx - decalX) / zoom, y: (centreY() + ry - decalY) / zoom };
};
// déplace la carte de dx, dy (unités SVG, dans le sens de l'écran)
export const deplacerEcran = (dx, dy) => {
  const [x, y] = tourner(dx, dy, true);
  decalX += x;
  decalY += y;
  appliquerVue();
};
// De combien la vue dépasse le fond de carte, sur chaque axe (ou s'écarte de son centre, s'il est plus petit qu'elle)
function depassement() {
  const [x0, y0] = projeter(CADRE_GEO[0], CADRE_GEO[3]),
    [x1, y1] = projeter(CADRE_GEO[1], CADRE_GEO[2]),
    l = (carteSvg.clientWidth * unite()) / 2,
    h = (carteSvg.clientHeight * unite()) / 2,
    a = (rotation * Math.PI) / 180,
    c = Math.abs(Math.cos(a)),
    s = Math.abs(Math.sin(a));
  const axe = (centre, demi, debut, fin) =>
    fin - debut <= 2 * demi
      ? centre - (debut + fin) / 2
      : Math.min(0, centre - demi - debut) + Math.max(0, centre + demi - fin);
  return [
    axe(centreX() - decalX, l * c + h * s, x0 * zoom, x1 * zoom),
    axe(centreY() - decalY, l * s + h * c, y0 * zoom, y1 * zoom)
  ];
}
// Après un geste : la vue ne s'éloigne pas du fond de plus de 60 px. Si elle en était déjà plus loin (fiche ouverte,
// position GPS hors du domaine), elle n'est pas ramenée d'un coup : elle ne peut seulement pas s'éloigner davantage.
function retenir(avant) {
  const [x, y] = depassement(),
    trop = (d, a) => Math.sign(d) * Math.max(0, Math.abs(d) - Math.max(Math.abs(a), 60 * unite()));
  decalX += trop(x, avant[0]);
  decalY += trop(y, avant[1]);
}
export let carteBougee = 0;
const bornesZoom = z => Math.min(EN_LIGNE_HTTPS ? 40 : 14, Math.max(0.8, z));
// Garde le point de la carte sous (px, py) à la même place pendant un zoom ou une rotation
const ancrer = (px, py, nouveauZoom, nouvelleRotation) => {
  const avant = depassement(),
    m = versCarte(px, py);
  zoom = nouveauZoom;
  rotation = ((nouvelleRotation % 360) + 360) % 360;
  const [rx, ry] = tourner(px - centreX(), py - centreY(), true);
  decalX = centreX() + rx - zoom * m.x;
  decalY = centreY() + ry - zoom * m.y;
  retenir(avant);
  appliquerVue();
};
const zoomerEn = (px, py, f) => ancrer(px, py, bornesZoom(zoom * f), rotation);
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
// tourne la carte autour du centre de la vue (degrés, sens horaire) ; 0 remet le nord en haut
export const tournerCarte = deg => ancrer(centreX(), centreY(), zoom, deg);
// Suit la position GPS : la carte ne bouge que si le point sort du quart central de l'écran. Recentrer à chaque
// fix relançait tout le dessin de la carte (étiquettes, tuiles, flèches) toutes les 1 à 3 s, même sans mouvement.
export function suivreSurCarte(x, y) {
  const niveau = Math.max(zoom, 5),
    [ex, ey] = tourner(x * zoom + decalX - CENTRE_X, y * zoom + decalY - CENTRE_Y, false),
    dedans = niveau === zoom && Math.abs(ex) < CARTE_LARGEUR / 4 && Math.abs(ey) < CARTE_HAUTEUR / 4;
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
// angle, en degrés, de la droite qui relie deux doigts
const angleDoigts = (a, b) => (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
carteSvg.addEventListener('pointerdown', e => {
  doigts.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (doigts.size === 1) {
    debutGeste = { x: e.clientX, y: e.clientY, tx: decalX, ty: decalY };
    cibleAppui = e.target;
    deplacementGeste = 0;
  } else if (doigts.size === 2) {
    const [a, b] = [...doigts.values()];
    pincement = {
      d: Math.hypot(a.x - b.x, a.y - b.y),
      k: zoom,
      angle: angleDoigts(a, b),
      rot: rotation,
      tourne: false
    };
  }
});
window.addEventListener('pointermove', e => {
  if (!doigts.has(e.pointerId)) return;
  doigts.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (doigts.size === 2 && pincement) {
    const [a, b] = [...doigts.values()];
    const d = Math.hypot(a.x - b.x, a.y - b.y);
    const m = versSvg((a.x + b.x) / 2, (a.y + b.y) / 2);
    // deux doigts : pincer = zoom, tourner les doigts = rotation (autour du point entre les doigts)
    const ecart = ((angleDoigts(a, b) - pincement.angle + 540) % 360) - 180;
    if (Math.abs(ecart) > 2 && !pincement.tourne) {
      pincement.tourne = true;
      signaler('rotation-main');
    }
    ancrer(m.x, m.y, bornesZoom((pincement.k * d) / pincement.d), pincement.rot + ecart);
    deplacementGeste = 99;
    carteBougee = Date.now();
  } else if (doigts.size === 1 && debutGeste) {
    deplacementGeste = Math.max(deplacementGeste, Math.hypot(e.clientX - debutGeste.x, e.clientY - debutGeste.y));
    if (deplacementGeste > 6) {
      carteBougee = Date.now();
      const p0 = versSvg(debutGeste.x, debutGeste.y),
        p1 = versSvg(e.clientX, e.clientY),
        [ux, uy] = tourner(p1.x - p0.x, p1.y - p0.y, true),
        avant = depassement();
      decalX = debutGeste.tx + ux;
      decalY = debutGeste.ty + uy;
      retenir(avant);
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
// zoom au centre de la vue (clavier : + et −)
const zoomerAuCentre = f => {
  const c = centreVue();
  zoomerEn(c.x, c.y, f);
};
// au clavier : flèches pour se déplacer (un sixième d'écran), + et − pour zoomer, 0 pour tout voir
carteSvg.addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const pas = (carteSvg.clientWidth / 6) * unite(),
    actions = {
      ArrowLeft: () => deplacerEcran(pas, 0),
      ArrowRight: () => deplacerEcran(-pas, 0),
      ArrowUp: () => deplacerEcran(0, pas),
      ArrowDown: () => deplacerEcran(0, -pas),
      '+': () => zoomerAuCentre(1.6),
      '=': () => zoomerAuCentre(1.6),
      '-': () => zoomerAuCentre(1 / 1.6),
      0: toutVoir
    };
  if (!actions[e.key]) return;
  e.preventDefault();
  actions[e.key]();
  if (e.key.startsWith('Arrow')) appliquerVue();
});
// différé à la frame suivante : appliquerVue modifie le SVG observé (issue #77)
new ResizeObserver(() =>
  requestAnimationFrame(() => {
    if (CARTE_X !== undefined) appliquerVue();
  })
).observe(carteSvg);

export let modeAjout = false,
  pointEnAttente = null,
  modeChoix = null;
function pointCarte(e) {
  const s = versSvg(e.clientX, e.clientY),
    p = versCarte(s.x, s.y);
  return { x: +p.x.toFixed(1), y: +p.y.toFixed(1) };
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
  $('#addBtn').textContent = v ? 'Touchez la carte…' : 'Ajouter un point';
};

// modifiée depuis d'autres fichiers (un import ne peut pas être réaffecté)
export const changerModeChoix = v => (modeChoix = v);
// en quittant la carte (téléphone) : fin du choix d'un lieu ; en y revenant : recadrer
ecouter('ecran', (pv, v) => {
  const wide = GRAND_ECRAN.matches;
  if (v !== 'vMap' && !wide) {
    modeChoix = null;
    $('#pickhint').classList.remove('on');
  }
  if ((v === 'vMap' || wide) && CARTE_X !== undefined) appliquerVue();
});
// Ajout de point et déplacement : boutons et formulaire (posés une fois par initialiserDeplacement(), appelée par js/main.js)
export function initialiserDeplacement() {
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
}
