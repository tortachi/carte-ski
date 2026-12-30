// @ts-check
/*
 * Résumé du séjour en image à partager, et données datées (âge de la météo et des calculs).
 */
import { VILLAGES_CARTE } from '../base/constantes.js';
import { noterErreur } from '../base/erreurs.js';
import { avertir, distanceTexte } from '../base/outils.js';
import { altitudes } from '../carte/relief.js';
import { afficherCarnet, BADGES_OBTENUS, statsDesJours } from '../ecrans/carnet.js';
import { CARTE_HAUTEUR, CARTE_LARGEUR, CARTE_X, CARTE_Y, PISTES, REMONTEES } from '../etat.js';
import { lireTrace } from '../gps/suivi.js';
/* ================= Résumé du séjour (image à partager) ================= */
const COULEURS_RESUME = { v: '#169b48', b: '#1f6fd1', r: '#d62828', n: '#111111', f: '#555555', h: '#8a5a2b' };
const COULEURS_JOURS = ['#ff8a00', '#8a3ffc', '#00a3a3', '#e6197a', '#2e7d32', '#1f6fd1', '#c0392b', '#795548'];
async function dessinerResume() {
  const days = await statsDesJours(),
    ks = Object.keys(days).sort();
  if (!ks.length) {
    avertir("Rien à résumer pour l'instant");
    return null;
  }
  try {
    await document.fonts.ready;
  } catch (e) {}
  const W = 1080,
    H = 1350,
    cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const c = cv.getContext('2d');
  const F = (/** @type {number} */ w, /** @type {number} */ s, /** @type {string} */ f = '') =>
    `${w} ${s}px ${f === 'c' ? '"Barlow Condensed"' : 'Barlow'},sans-serif`;
  // fond et en-tête
  c.fillStyle = '#f3f6f8';
  c.fillRect(0, 0, W, H);
  c.fillStyle = '#0e4a5c';
  c.fillRect(0, 0, W, 190);
  const dl = (/** @type {string} */ d) =>
    new Date(d + 'T12:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });
  c.fillStyle = '#fff';
  c.font = F(700, 64, 'c');
  c.fillText("Tignes – Val d'Isère", 56, 92);
  c.font = F(500, 32);
  c.globalAlpha = 0.85;
  c.fillText(ks.length > 1 ? `Du ${dl(ks[0])} au ${dl(ks[ks.length - 1])}` : dl(ks[0]), 56, 146);
  c.globalAlpha = 1;
  // chiffres
  let dz = 0,
    dist = 0,
    vmax = 0;
  const uniq = new Set();
  /** Dénivelé par jour. @type {[jour: string, metres: number][]} */
  const per = [];
  ks.forEach(d => {
    const D = days[d];
    const d1 = Math.max(
      D.p.reduce((a, p) => a + p.dz, 0),
      D.trk ? D.trk.desc : 0
    );
    dz += d1;
    dist += D.trk ? D.trk.dist : D.p.reduce((a, p) => a + p.L, 0);
    if (D.trk) vmax = Math.max(vmax, D.trk.vmax);
    D.u.forEach(p => uniq.add((p.n || p.id) + '|' + p.c));
    per.push([d, d1]);
  });
  const tiles = [
    [String(ks.length), ks.length > 1 ? 'jours de ski' : 'jour de ski'],
    [(dz / 1000).toFixed(1).replace('.', ',') + ' km', 'de dénivelé'],
    [String(uniq.size), 'pistes différentes'],
    [vmax ? Math.round(vmax) + ' km/h' : '—', 'record de vitesse']
  ];
  const tw = (W - 56 * 2 - 3 * 20) / 4;
  tiles.forEach(([v, l], i) => {
    const x = 56 + i * (tw + 20),
      y = 220;
    c.fillStyle = ['#0e4a5c', '#111', '#169b48', '#d62828'][i];
    rectangleArrondi(c, x, y, tw, 150, 22);
    c.fill();
    c.fillStyle = '#fff';
    c.font = F(700, v.length > 7 ? 52 : 62, 'c');
    c.fillText(v, x + 20, y + 78);
    c.font = F(500, 24);
    c.globalAlpha = 0.9;
    c.fillText(l, x + 20, y + 122);
    c.globalAlpha = 1;
  });
  // carte : pistes en fond, pistes faites en couleur, traces GPS par jour
  const mx = 56,
    my = 400,
    mw = W - 112,
    mh = 560;
  c.fillStyle = '#fff';
  rectangleArrondi(c, mx, my, mw, mh, 24);
  c.fill();
  const allDone = new Set();
  ks.forEach(d => days[d].p.forEach(p => allDone.add(p.id)));
  const trks = ks.map(d => lireTrace(d));
  let bx0 = 1e9,
    by0 = 1e9,
    bx1 = -1e9,
    by1 = -1e9;
  const grow = (/** @type {number} */ x, /** @type {number} */ y) => {
    bx0 = Math.min(bx0, x);
    by0 = Math.min(by0, y);
    bx1 = Math.max(bx1, x);
    by1 = Math.max(by1, y);
  };
  trks.forEach(a => a.forEach(p => grow(p[1], p[2])));
  PISTES.forEach(p => {
    if (allDone.has(p.id))
      p.s.forEach((/** @type {number[]} */ s) => {
        for (let i = 0; i < s.length; i += 2) grow(s[i], s[i + 1]);
      });
  });
  if (bx0 > bx1) {
    bx0 = CARTE_X;
    by0 = CARTE_Y;
    bx1 = CARTE_X + CARTE_LARGEUR;
    by1 = CARTE_Y + CARTE_HAUTEUR;
  }
  const pad = 60;
  bx0 -= pad;
  by0 -= pad;
  bx1 += pad;
  by1 += pad;
  const sc = Math.min((mw - 40) / (bx1 - bx0), (mh - 40) / (by1 - by0)),
    ox = mx + (mw - (bx1 - bx0) * sc) / 2,
    oy = my + (mh - (by1 - by0) * sc) / 2;
  /** @type {(x: number, y: number) => [number, number]} */
  const P = (x, y) => [ox + (x - bx0) * sc, oy + (y - by0) * sc];
  c.save();
  rectangleArrondi(c, mx, my, mw, mh, 24);
  c.clip();
  c.lineCap = c.lineJoin = 'round';
  const line = (/** @type {number[]} */ s) => {
    c.beginPath();
    for (let i = 0; i < s.length; i += 2) {
      const [x, y] = P(s[i], s[i + 1]);
      i ? c.lineTo(x, y) : c.moveTo(x, y);
    }
    c.stroke();
  };
  c.strokeStyle = '#d9e1e6';
  c.lineWidth = 2;
  PISTES.forEach(p => p.s.forEach(line));
  REMONTEES.forEach(l => {
    if (l.t !== 'Tapis' && !l.hide) {
      c.setLineDash([6, 5]);
      c.strokeStyle = '#b8c3ca';
      line(l.s);
      c.setLineDash([]);
      c.strokeStyle = '#d9e1e6';
    }
  });
  c.lineWidth = 5;
  PISTES.forEach(p => {
    if (!allDone.has(p.id)) return;
    c.strokeStyle = COULEURS_RESUME[p.c] || '#111';
    p.s.forEach(line);
  });
  c.lineWidth = 3;
  c.globalAlpha = 0.85;
  trks.forEach((a, i) => {
    if (a.length < 2) return;
    c.strokeStyle = COULEURS_JOURS[i % COULEURS_JOURS.length];
    c.beginPath();
    a.forEach((p, j) => {
      const [x, y] = P(p[1], p[2]);
      const q = a[j - 1];
      j && p[0] - q[0] < 180 && Math.hypot(p[1] - q[1], p[2] - q[2]) < 50 ? c.lineTo(x, y) : c.moveTo(x, y);
    });
    c.stroke();
  });
  c.globalAlpha = 1;
  VILLAGES_CARTE.forEach(([n, x, y]) => {
    const [px, py] = P(x, y);
    if (px < mx || px > mx + mw || py < my || py > my + mh) return;
    c.font = F(700, 24, 'c');
    c.lineWidth = 6;
    c.strokeStyle = '#fff';
    c.strokeText(String(n), px + 8, py + 6);
    c.fillStyle = '#10212c';
    c.fillText(String(n), px + 8, py + 6);
    c.beginPath();
    c.arc(px, py, 5, 0, 7);
    c.fill();
  });
  c.restore();
  // dénivelé par jour
  const by = 1000,
    bh = 170,
    max = Math.max(1, ...per.map(p => p[1]));
  c.fillStyle = '#10212c';
  c.font = F(700, 30, 'c');
  c.fillText('Dénivelé par jour', 56, by);
  const n = per.length,
    gap = 14,
    bw = Math.min(110, (W - 112 - gap * (n - 1)) / n);
  per.forEach(([d, v], i) => {
    const h = Math.max(4, (v / max) * bh),
      x = 56 + i * (bw + gap),
      y = by + 20 + bh - h;
    c.fillStyle = COULEURS_JOURS[i % COULEURS_JOURS.length];
    rectangleArrondi(c, x, y, bw, h, 8);
    c.fill();
    c.fillStyle = '#10212c';
    c.font = F(600, 22);
    c.textAlign = 'center';
    c.fillText((v / 1000).toFixed(1).replace('.', ','), x + bw / 2, y - 8);
    c.fillStyle = '#5b6b76';
    c.fillText(
      new Date(d + 'T12:00').toLocaleDateString('fr-FR', { weekday: 'short' }).replace('.', ''),
      x + bw / 2,
      by + 20 + bh + 30
    );
    c.textAlign = 'left';
  });
  // défis et pied
  const ok = BADGES_OBTENUS.slice(0, 6);
  c.fillStyle = '#10212c';
  c.font = F(700, 30, 'c');
  c.fillText(ok.length ? `Défis réussis (${BADGES_OBTENUS.length})` : 'Défis', 56, 1280);
  c.font = F(500, 24);
  c.fillStyle = '#5b6b76';
  c.fillText(ok.length ? ok.join(' · ').slice(0, 80) : 'À vous de jouer la prochaine fois !', 56, 1318);
  c.textAlign = 'right';
  c.font = F(500, 20);
  c.fillText(`${distanceTexte(dist)} parcourus · carte ski`, W - 56, 1318);
  c.textAlign = 'left';
  return cv;
}
/** @type {(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) => void} */
function rectangleArrondi(c, x, y, w, h, r) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}
/** @type {(btn?: any) => Promise<void>} */
export async function partagerResume(btn) {
  const t0 = btn && btn.textContent;
  if (btn) {
    btn.disabled = true;
    btn.textContent = "Préparation de l'image…";
  }
  try {
    await altitudes(); // sans le relief, l'image montrerait un dénivelé nul : l'échec est dit ci-dessous
    await afficherCarnet();
    const cv = await dessinerResume();
    if (!cv) return;
    const blob = await new Promise(r => cv.toBlob(r, 'image/png'));
    // toBlob renvoie null si le téléphone manque de mémoire : on le dit au lieu de partager un fichier vide
    if (!blob) throw new Error('image du séjour : toBlob a renvoyé null');
    const f = new File([blob], 'resume-ski-tignes-val-disere.png', { type: 'image/png' });
    try {
      if (navigator.canShare && navigator.canShare({ files: [f] })) {
        await navigator.share({ files: [f], title: 'Mon séjour au ski' });
        return;
      }
    } catch (e) {
      if (e.name === 'AbortError') return;
    }
    const u = URL.createObjectURL(blob),
      a = document.createElement('a');
    a.href = u;
    a.download = f.name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(u), 30000);
    avertir('Image enregistrée');
  } catch (e) {
    noterErreur(e && e.message, 'image du séjour', false, 'autre');
    avertir("L'image n'a pas pu être créée");
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.textContent = t0;
    }
  }
}
document.addEventListener('click', e => {
  const b = /** @type {any} */ (e.target).closest('[data-tact=resume]');
  if (b) {
    e.preventDefault();
    partagerResume(b);
  }
});
