/*
 * Carte 2D : zoom, déplacement au doigt ou à la souris, taille des étiquettes, toucher la carte, ajout d'un
 * point perso.
 */
import { ecouter, signaler } from '../base/evenements.js';
import { $, HOSTED, svg, vp } from '../base/outils.js';
import { CX, CY, mine, persist, VH, VW, WIDE, X0 } from '../etat.js';
import { fermerFiche, ouvrirFiche } from './panneau.js';
/* ================= Zoom, déplacement, étiquettes ================= */
export let k = 1,
  tx = 0,
  ty = 0,
  raf = 0,
  dtm = 0;
export const unit = () => Math.max(VW / (svg.clientWidth || 1), VH / (svg.clientHeight || 1));
export function scaleIcons() {
  const s = `scale(${(unit() / k).toFixed(4)})`;
  vp.querySelectorAll('.ic').forEach(e => e.setAttribute('transform', s));
}
// Taille des étiquettes selon le zoom : variables CSS posées sur la carte (CSSOM, permis par la CSP ; une
// feuille <style> écrite par le script serait refusée sans 'unsafe-inline'). Règles dans css/app.css (.lbl).
export function sizeText() {
  const u = unit() / k;
  const f = svg.classList.contains('photo') ? 1.6 : 1;
  svg.style.setProperty('--lf', (12 * u).toFixed(3) + 'px');
  svg.style.setProperty('--ls', (3.5 * u * f).toFixed(3) + 'px');
  svg.style.setProperty('--lfv', (17 * u).toFixed(3) + 'px');
  svg.style.setProperty('--lsv', (4 * u * f).toFixed(3) + 'px');
}
export const apply = () => {
  vp.setAttribute('transform', `translate(${tx} ${ty}) scale(${k})`);
  if (!raf)
    raf = requestAnimationFrame(() => {
      raf = 0;
      svg.classList.toggle('k3', k >= 3.2 && k < 7);
      svg.classList.toggle('k4', k >= 7);
      scaleIcons();
      sizeText();
    });
  clearTimeout(dtm);
  dtm = setTimeout(() => {
    signaler('carte-bougee');
  }, 120);
};
export const toSvg = (cx, cy) => {
  const pt = svg.createSVGPoint();
  pt.x = cx;
  pt.y = cy;
  return pt.matrixTransform(svg.getScreenCTM().inverse());
};
export let userMoved = 0;
const zoomAt = (px, py, f) => {
  const nk = Math.min(HOSTED ? 40 : 14, Math.max(0.8, k * f));
  tx = px - ((px - tx) * nk) / k;
  ty = py - ((py - ty) * nk) / k;
  k = nk;
  apply();
};
const fit = () => {
  k = 1;
  tx = 0;
  ty = 0;
  apply();
};
export const focusOn = (x, y, z = 4.5) => {
  k = z;
  tx = CX - x * k;
  ty = CY - y * k;
  apply();
};
export function fitBox(a, b, c, d) {
  const z = Math.min(9, 0.8 * Math.min(VW / Math.max(c - a, 30), VH / Math.max(d - b, 30)));
  focusOn((a + c) / 2, (b + d) / 2, z);
}
const ptrs = new Map();
export let start = null,
  downT = null,
  moved = 0,
  pinch = null;
svg.addEventListener('pointerdown', e => {
  ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (ptrs.size === 1) {
    start = { x: e.clientX, y: e.clientY, tx, ty };
    downT = e.target;
    moved = 0;
  } else if (ptrs.size === 2) {
    const [a, b] = [...ptrs.values()];
    pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), k };
  }
});
window.addEventListener('pointermove', e => {
  if (!ptrs.has(e.pointerId)) return;
  ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (ptrs.size === 2 && pinch) {
    const [a, b] = [...ptrs.values()];
    const d = Math.hypot(a.x - b.x, a.y - b.y);
    const m = toSvg((a.x + b.x) / 2, (a.y + b.y) / 2);
    zoomAt(m.x, m.y, (pinch.k * d) / pinch.d / k);
    moved = 99;
    userMoved = Date.now();
  } else if (ptrs.size === 1 && start) {
    moved = Math.max(moved, Math.hypot(e.clientX - start.x, e.clientY - start.y));
    if (moved > 6) {
      userMoved = Date.now();
      const p0 = toSvg(start.x, start.y),
        p1 = toSvg(e.clientX, e.clientY);
      tx = start.tx + p1.x - p0.x;
      ty = start.ty + p1.y - p0.y;
      apply();
    }
  }
});
const up = e => {
  if (!ptrs.has(e.pointerId)) return;
  ptrs.delete(e.pointerId);
  if (ptrs.size < 2) pinch = null;
  if (ptrs.size === 0) {
    if (moved <= 6 && start) tap(e);
    start = null;
  } else {
    const r = [...ptrs.values()][0];
    start = { x: r.x, y: r.y, tx, ty };
    moved = 99;
  }
};
window.addEventListener('pointerup', up);
window.addEventListener('pointercancel', e => {
  ptrs.delete(e.pointerId);
  start = null;
  pinch = null;
});
svg.addEventListener(
  'wheel',
  e => {
    e.preventDefault();
    const p = toSvg(e.clientX, e.clientY);
    zoomAt(p.x, p.y, e.deltaY < 0 ? 1.2 : 1 / 1.2);
  },
  { passive: false }
);
export const zc = () => {
  const r = svg.getBoundingClientRect();
  return toSvg(r.left + r.width / 2, r.top + r.height / 2);
};
$('#zin').onclick = () => {
  const c = zc();
  zoomAt(c.x, c.y, 1.6);
};
$('#zout').onclick = () => {
  const c = zc();
  zoomAt(c.x, c.y, 1 / 1.6);
};
$('#zfit').onclick = fit;
new ResizeObserver(() => {
  if (X0 !== undefined) apply();
}).observe(svg);

export let addMode = false,
  pending = null,
  pickMode = null;
function worldOf(e) {
  const p = toSvg(e.clientX, e.clientY);
  return { x: +((p.x - tx) / k).toFixed(1), y: +((p.y - ty) / k).toFixed(1) };
}
export function tap(e) {
  if (pickMode) {
    const w = worldOf(e);
    signaler('lieu-choisi', pickMode, w.x, w.y);
    return;
  }
  if (addMode) {
    pending = worldOf(e);
    $('#pName').value = '';
    $('#dlgAdd').classList.add('on');
    $('#pName').focus();
    return;
  }
  $('#lay').classList.remove('on');
  if (downT && downT.closest && downT.closest('#gMe')) {
    ouvrirFiche('me');
    return;
  }
  const g = downT && downT.closest && downT.closest('[data-id]');
  if (g) ouvrirFiche(g.dataset.id);
  else fermerFiche();
}
const setAdd = v => {
  addMode = v;
  $('#addBtn').setAttribute('aria-pressed', v);
  $('#addBtn').textContent = v ? 'Touchez la carte…' : '+ Mon point';
};
$('#addBtn').onclick = () => {
  setAdd(!addMode);
  fermerFiche();
};
$('#fAdd').addEventListener('submit', e => {
  e.preventDefault();
  const n = $('#pName').value.trim();
  if (!n || !pending) return;
  mine.push({
    id: 'm' + Date.now(),
    n,
    t: $('#pType').value,
    x: pending.x,
    y: pending.y,
    own: 1,
    ts: new Date().toLocaleDateString('fr-FR')
  });
  persist();
  signaler('mes-points');
  $('#dlgAdd').classList.remove('on');
  setAdd(false);
});
$('#pCancel').onclick = () => $('#dlgAdd').classList.remove('on');

// modifiées depuis d'autres fichiers (un import ne peut pas être réaffecté)
export const setPickMode = v => (pickMode = v);
export const setTy = v => (ty = v);
// en quittant la carte (téléphone) : fin du choix d'un lieu ; en y revenant : recadrer
ecouter('ecran', (pv, v) => {
  const wide = WIDE.matches;
  if (v !== 'vMap' && !wide) {
    pickMode = null;
    $('#pickhint').classList.remove('on');
  }
  if ((v === 'vMap' || wide) && X0 !== undefined) apply();
});
