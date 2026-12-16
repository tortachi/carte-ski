/*
 * Résumé du séjour en image à partager, et données datées (âge de la météo et des calculs).
 */
import { HOSTED, TZ, dayOf, html, km, logErr, nowMin, secOf, toast } from './01-outils.js';
import { VIL } from './02-constantes.js';
import { LI, PI, VH, VW, X0, Y0 } from './04-etat.js';
import { WX, fetchWx, todayStr, wxVal } from './09-meteo-soleil.js';
import { trkLoad } from './10-gps.js';
import { BADGES_OK, dayStats, renderCarnet } from './11-carnet.js';
/* ================= Résumé du séjour (image à partager) ================= */
const HEX = { v: '#169b48', b: '#1f6fd1', r: '#d62828', n: '#111111', f: '#555555' };
const DAYCOL = ['#ff8a00', '#8a3ffc', '#00a3a3', '#e6197a', '#2e7d32', '#1f6fd1', '#c0392b', '#795548'];
async function makeResume() {
  const days = await dayStats(),
    ks = Object.keys(days).sort();
  if (!ks.length) {
    toast("Rien à résumer pour l'instant");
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
  const F = (w, s, f) => `${w} ${s}px ${f === 'c' ? '"Barlow Condensed"' : 'Barlow'},sans-serif`;
  // fond et en-tête
  c.fillStyle = '#f3f6f8';
  c.fillRect(0, 0, W, H);
  c.fillStyle = '#0e4a5c';
  c.fillRect(0, 0, W, 190);
  const dl = d => new Date(d + 'T12:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });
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
  const uniq = new Set(),
    per = [];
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
    rr(c, x, y, tw, 150, 22);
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
  rr(c, mx, my, mw, mh, 24);
  c.fill();
  const allDone = new Set();
  ks.forEach(d => days[d].p.forEach(p => allDone.add(p.id)));
  const trks = ks.map(d => trkLoad(d));
  let bx0 = 1e9,
    by0 = 1e9,
    bx1 = -1e9,
    by1 = -1e9;
  const grow = (x, y) => {
    bx0 = Math.min(bx0, x);
    by0 = Math.min(by0, y);
    bx1 = Math.max(bx1, x);
    by1 = Math.max(by1, y);
  };
  trks.forEach(a => a.forEach(p => grow(p[1], p[2])));
  PI.forEach(p => {
    if (allDone.has(p.id))
      p.s.forEach(s => {
        for (let i = 0; i < s.length; i += 2) grow(s[i], s[i + 1]);
      });
  });
  if (bx0 > bx1) {
    bx0 = X0;
    by0 = Y0;
    bx1 = X0 + VW;
    by1 = Y0 + VH;
  }
  const pad = 60;
  bx0 -= pad;
  by0 -= pad;
  bx1 += pad;
  by1 += pad;
  const sc = Math.min((mw - 40) / (bx1 - bx0), (mh - 40) / (by1 - by0)),
    ox = mx + (mw - (bx1 - bx0) * sc) / 2,
    oy = my + (mh - (by1 - by0) * sc) / 2;
  const P = (x, y) => [ox + (x - bx0) * sc, oy + (y - by0) * sc];
  c.save();
  rr(c, mx, my, mw, mh, 24);
  c.clip();
  c.lineCap = c.lineJoin = 'round';
  const line = s => {
    c.beginPath();
    for (let i = 0; i < s.length; i += 2) {
      const [x, y] = P(s[i], s[i + 1]);
      i ? c.lineTo(x, y) : c.moveTo(x, y);
    }
    c.stroke();
  };
  c.strokeStyle = '#d9e1e6';
  c.lineWidth = 2;
  PI.forEach(p => p.s.forEach(line));
  LI.forEach(l => {
    if (l.t !== 'Tapis' && !l.hide) {
      c.setLineDash([6, 5]);
      c.strokeStyle = '#b8c3ca';
      line(l.s);
      c.setLineDash([]);
      c.strokeStyle = '#d9e1e6';
    }
  });
  c.lineWidth = 5;
  PI.forEach(p => {
    if (!allDone.has(p.id)) return;
    c.strokeStyle = HEX[p.c] || '#111';
    p.s.forEach(line);
  });
  c.lineWidth = 3;
  c.globalAlpha = 0.85;
  trks.forEach((a, i) => {
    if (a.length < 2) return;
    c.strokeStyle = DAYCOL[i % DAYCOL.length];
    c.beginPath();
    a.forEach((p, j) => {
      const [x, y] = P(p[1], p[2]);
      const q = a[j - 1];
      j && p[0] - q[0] < 180 && Math.hypot(p[1] - q[1], p[2] - q[2]) < 50 ? c.lineTo(x, y) : c.moveTo(x, y);
    });
    c.stroke();
  });
  c.globalAlpha = 1;
  VIL.forEach(([n, x, y]) => {
    const [px, py] = P(x, y);
    if (px < mx || px > mx + mw || py < my || py > my + mh) return;
    c.font = F(700, 24, 'c');
    c.lineWidth = 6;
    c.strokeStyle = '#fff';
    c.strokeText(n, px + 8, py + 6);
    c.fillStyle = '#10212c';
    c.fillText(n, px + 8, py + 6);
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
    c.fillStyle = DAYCOL[i % DAYCOL.length];
    rr(c, x, y, bw, h, 8);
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
  const ok = BADGES_OK.slice(0, 6);
  c.fillStyle = '#10212c';
  c.font = F(700, 30, 'c');
  c.fillText(ok.length ? `Défis réussis (${BADGES_OK.length})` : 'Défis', 56, 1280);
  c.font = F(500, 24);
  c.fillStyle = '#5b6b76';
  c.fillText(ok.length ? ok.join(' · ').slice(0, 80) : 'À vous de jouer la prochaine fois !', 56, 1318);
  c.textAlign = 'right';
  c.font = F(500, 20);
  c.fillText(`${km(dist)} parcourus · carte ski`, W - 56, 1318);
  c.textAlign = 'left';
  return cv;
}
function rr(c, x, y, w, h, r) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}
export async function shareResume(btn) {
  const t0 = btn && btn.textContent;
  if (btn) {
    btn.disabled = true;
    btn.textContent = "Préparation de l'image…";
  }
  try {
    await renderCarnet();
    const cv = await makeResume();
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
    toast('Image enregistrée');
  } catch (e) {
    logErr(e && e.message, 'image du séjour');
    toast("L'image n'a pas pu être créée");
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.textContent = t0;
    }
  }
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-tact=resume]');
  if (b) {
    e.preventDefault();
    shareResume(b);
  }
});

/* ================= Données périmées : on garde, on date, on prévient ================= */
// Toute donnée téléchargée (météo aujourd'hui, état des pistes peut-être un jour) reste affichée
// même sans réseau ; on indique simplement de quand elle date et, au-delà d'un seuil, qu'elle est peut-être dépassée.
function ageTxt(t) {
  const m = Math.round((Date.now() - t) / 60000);
  return m < 1
    ? "à l'instant"
    : m < 60
      ? `il y a ${m} min`
      : m < 1440
        ? `il y a ${Math.round(m / 60)} h`
        : `il y a ${Math.round(m / 1440)} j`;
}
// « de 16 h 35 » le jour même, « du vendredi 11 à 17 h 05 » sinon
function whenTxt(t) {
  const s = secOf(t),
    hm = String(Math.floor(s / 3600)).padStart(2, '0') + ' h ' + String(Math.floor(s / 60) % 60).padStart(2, '0');
  return dayOf(t) === todayStr()
    ? 'de ' + hm
    : 'du ' + new Date(t).toLocaleDateString('fr-FR', { timeZone: TZ, weekday: 'long', day: 'numeric' }) + ' à ' + hm;
}
export function freshLine(t, okMin, src) {
  const old = (Date.now() - t) / 60000 > okMin;
  return html`<p class="small fresh${old ? ' old' : ''}">
    ${old ? '⚠ ' : ''}${src} ${whenTxt(t)}
    (${ageTxt(t)})${old ? (navigator.onLine ? ' : peut-être dépassée, touchez Actualiser' : ' : peut-être dépassée, pas de réseau pour la mettre à jour') : ''}
  </p>`;
}
// La météo couvre-t-elle encore aujourd'hui ? (prévision sur 3 jours)
export const wxCovers = () => !!WX && wxVal(1, 'temperature_2m', Math.min(Math.max(nowMin(), 0), 1439)) !== null;
export function wxTooOld() {
  return html`<div class="warn">
    La dernière météo date ${whenTxt(WX.t)} et ne couvre plus aujourd'hui.
    ${navigator.onLine ? 'Touchez Actualiser.' : 'Elle se mettra à jour dès que vous aurez du réseau.'}
  </div>`;
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && HOSTED && navigator.onLine && (!WX || Date.now() - WX.t > 3600e3))
    fetchWx();
});
