/*
 * Guidage GPS pas à pas le long d'un trajet.
 */
import { CC, CN } from '../base/constantes.js';
import { ecouter } from '../base/evenements.js';
import { $, fmt, GEO, km, toast } from '../base/outils.js';
import { nowMin } from '../base/temps.js';
import { focusOn, k, userMoved } from '../carte/deplacement.js';
import { GUIDE, ME, setGUIDE, ST } from '../etat.js';
import { nearK } from '../logique/reseau.js';
import { sunOff } from '../meteo/soleil-neige.js';
import { dijkstra, graphOr } from '../trajet/calcul.js';
import { summarize } from '../trajet/etapes.js';
import { drawRoute, lastRoute, routeCoords, setLastRoute } from '../trajet/trace.js';
import { gpsStart } from './suivi.js';
/* ================= Guidage GPS ================= */
export function startGuide(steps, opt) {
  if (!GEO) return;
  gpsStart();
  const P = [],
    cum = [],
    sIdx = [];
  let L = 0;
  steps.forEach((st, i) => {
    for (let j = 0; j < st.pts.length; j += 2) {
      const x = st.pts[j],
        y = st.pts[j + 1];
      if (P.length) {
        const lx = P[P.length - 2],
          ly = P[P.length - 1];
        L += Math.hypot(x - lx, y - ly) * 10;
      }
      P.push(x, y);
      cum.push(L);
      sIdx.push(i);
    }
  });
  setGUIDE({ steps, P, cum, sIdx, i: 0, off: 0, opt: opt || {}, total: steps.reduce((a, s) => a + s.sec, 0) });
  $('#guide').classList.add('on');
  $('#banner').classList.remove('on');
  sunOff();
  if (ME) guideTick();
  else {
    $('#gTxt').textContent = 'Recherche de votre position…';
    $('#gSub').textContent = '';
    $('#gNext').textContent = '';
  }
}
export function stopGuide() {
  setGUIDE(null);
  $('#guide').classList.remove('on', 'off');
}
$('#gX').onclick = stopGuide;
const verb = s =>
  s.kind === 'l'
    ? (s.up ? 'Prenez ↑ ' : 'Descendez en ') + s.lab.replace(/^descente en /i, '')
    : s.kind === 'bus'
      ? s.lab
      : 'Skiez ' + s.lab;
export async function guideTick() {
  const g = GUIDE;
  if (!g || !ME) return;
  const P = g.P,
    n = P.length / 2;
  // distance au SEGMENT i→i+1 du tracé (et non à ses points : une remontée de 1,5 km n'a que deux points)
  const D = i => {
      const ax = P[2 * i],
        ay = P[2 * i + 1];
      if (i >= n - 1) return Math.hypot(ax - ME.x, ay - ME.y);
      const bx = P[2 * i + 2],
        by = P[2 * i + 3],
        vx = bx - ax,
        vy = by - ay,
        l2 = vx * vx + vy * vy;
      const u = l2 ? Math.max(0, Math.min(1, ((ME.x - ax) * vx + (ME.y - ay) * vy) / l2)) : 0;
      return Math.hypot(ax + u * vx - ME.x, ay + u * vy - ME.y);
    },
    tol = (70 + Math.min(60, ME.acc)) / 10;
  // Fenêtre devant soi ; on retient le PREMIER point aussi proche que le meilleur (à 30 m près) :
  // sur une journée en boucle, le trajet repasse au même endroit et il ne faut pas sauter au passage suivant.
  let bd = 1e9;
  const a = Math.max(0, g.i - 30),
    b = g.off > 1 ? n : Math.min(n, g.i + 400);
  for (let i = a; i < b; i++) bd = Math.min(bd, D(i));
  let best = g.i;
  for (let i = a; i < b; i++)
    if (D(i) <= bd + 3) {
      best = i;
      break;
    }
  // Perdu depuis plusieurs positions : on se recale sur tout le trajet, même en arrière.
  if (bd > tol && g.off >= 2) {
    let b2 = 1e9,
      i2 = -1;
    for (let i = 0; i < n; i++) {
      const d = D(i);
      if (d < b2) {
        b2 = d;
        i2 = i;
      }
    }
    if (b2 <= tol) {
      bd = b2;
      best = i2;
      for (let i = 0; i < n; i++)
        if (D(i) <= b2 + 3) {
          best = i;
          break;
        }
      g.i = best;
    }
  }
  const dm = bd * 10;
  if (bd > tol) {
    g.off++;
  } else {
    g.off = 0;
    g.i = Math.max(g.i, best);
  }
  if (g.off >= 1) {
    $('#guide').classList.add('off');
    if (g.off < 2) {
      $('#gTxt').textContent = `Hors trajet (${Math.round(dm)} m)`;
      $('#gSub').textContent = 'Rejoignez le trait orange';
      return;
    }
    if (g.opt.dst && !g.busy) {
      g.busy = true;
      $('#gTxt').textContent = 'Hors trajet · recalcul…';
      let G = null,
        R = null;
      try {
        G = await graphOr();
        // guidage d'un trajet à skis : le nouveau trajet reste à skis
        if (G && ME)
          R = dijkstra(
            G,
            nearK(G, ME.x, ME.y),
            g.opt.dst,
            nowMin(),
            g.opt.maxr || ST.lvl,
            g.opt.ski ? { noBus: true } : {}
          );
      } finally {
        // même si le calcul plante, le recalcul reste possible à la position suivante
        g.busy = false;
      }
      if (R && GUIDE === g) {
        const S = summarize(G, R);
        setLastRoute({ G, R, S, dst: g.opt.dst, maxr: g.opt.maxr, ski: g.opt.ski });
        drawRoute(routeCoords(lastRoute));
        startGuide(S.steps, { ...g.opt, eta: nowMin() + R.t / 60 });
        toast('Nouveau trajet calculé');
        return;
      }
    }
    $('#gTxt').textContent = `Hors trajet (${Math.round(dm)} m)`;
    $('#gSub').textContent = 'Rejoignez le trait orange';
    return;
  }
  $('#guide').classList.remove('off');
  const si = g.sIdx[g.i],
    st = g.steps[si];
  let endI = g.i;
  while (endI < n - 1 && g.sIdx[endI + 1] === si) endI++;
  const rem = Math.max(0, g.cum[endI] - g.cum[g.i]),
    toEnd = g.cum[n - 1] - g.cum[g.i];
  if (toEnd < 40 || (g.i >= n * 0.7 && Math.hypot(P[2 * n - 2] - ME.x, P[2 * n - 1] - ME.y) * 10 < 50)) {
    $('#gTxt').textContent = 'Vous êtes arrivé';
    $('#gSub').textContent = '';
    $('#gNext').textContent = '';
    // une seule fois, et seulement pour ce guidage : un guidage relancé entre-temps n'est pas arrêté
    if (!g.endT)
      g.endT = setTimeout(() => {
        if (GUIDE === g) stopGuide();
      }, 6000);
    return;
  }
  const remSec =
    g.steps.slice(si + 1).reduce((a, s) => a + s.sec, 0) + st.sec * Math.min(1, rem / Math.max(1, st.L || rem || 1));
  // pastille de l'étape : initiale de la couleur pour une piste, « Bus », ou flèche de la remontée
  let fond = 'var(--head)',
    ico = st.up ? '↑' : '↓';
  if (st.kind === 'p') [fond, ico] = [CC[st.c], CN[st.c][0]];
  else if (st.kind === 'bus') [fond, ico] = ['#6d8b74', 'Bus'];
  $('#gIco').style.background = fond;
  $('#gIco').textContent = ico;
  $('#gTxt').textContent = verb(st);
  $('#gSub').textContent =
    `${rem < 1000 ? Math.round(rem / 10) * 10 + ' m' : km(rem)} sur cette étape · arrivée vers ${fmt(nowMin() + remSec / 60)}`;
  const nx = g.steps[si + 1];
  $('#gNext').textContent = nx ? 'Ensuite : ' + verb(nx) : 'Ensuite : arrivée';
  if ($('#vMap').classList.contains('on') && Date.now() - userMoved > 15000) focusOn(ME.x, ME.y, Math.max(k, 5));
}
ecouter('position', () => GUIDE && guideTick());
ecouter('gps-arret', stopGuide);
