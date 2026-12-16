/*
 * Position GPS, enregistrement des journées, partage d'un point, guidage pas à pas,
 * alerte « il est temps de rentrer » et écran SOS.
 */
import {
  $,
  arr,
  cut,
  dur,
  fmt,
  GEO,
  HOSTED,
  html,
  IOS,
  isDay,
  isHM,
  km,
  load,
  logErr,
  nowMin,
  obj,
  parisTime,
  pick,
  raw,
  save,
  secOf,
  SIM,
  toast,
  toMin
} from './01-outils.js';
import { CC, CN, OPEN, PRJ } from './02-constantes.js';
import {
  DAY,
  DONEAT,
  GUIDE,
  LI,
  ME,
  PI,
  PO,
  ST,
  VH,
  VW,
  X0,
  Y0,
  byId,
  done,
  mine,
  persist,
  setDAY,
  setGUIDE,
  setME
} from './04-etat.js';
import { drawDone, drawPoi, fitBox, focusOn, k, openSheet, pathOf, scaleIcons, userMoved } from './05-carte.js';
import {
  dijkstra,
  drawRoute,
  extraOpt,
  fillPlaces,
  graphOr,
  lastRoute,
  latestDep,
  nearK,
  placeNodes,
  routeCoords,
  routeNow,
  setDep,
  setLastRoute,
  summarize
} from './06-trajet.js';
import { itMode, renderList, renderMe } from './07-vues.js';
import { T3 } from './08-vue-3d.js';
import { HM, WX, fetchWx, heights, renderWx, sunOff, todayStr, unPRJ, zAt } from './09-meteo-soleil.js';
import { go, renderCarnet } from './11-carnet.js';
import { RDV_IN, rdvRead } from './12-aujourdhui.js';
import { swRegister } from './15-outils-ski.js';
/* ================= GPS ================= */
// où autoriser la position sur iPhone (même chemin pour Safari et la carte installée sur l'écran d'accueil)
export const GEO_HELP =
  "Réglages › Confidentialité et sécurité › Service de localisation › Sites web Safari : « Lorsque l'app est active »";
export let watchId = null,
  REC = false,
  wakeL = null,
  lastPt = null,
  firstFix = true,
  GPS_DENIED = false,
  gpsErrT = 0;
export function drawMe() {
  const g = $('#gMe');
  if (!ME) {
    g.innerHTML = '';
    return;
  }
  g.innerHTML = html`<circle class="me0" cx="${ME.x}" cy="${ME.y}" r="${Math.max(1, ME.acc / 10)}" /><g
      transform="translate(${ME.x} ${ME.y})"
      class="ptr"
      ><g class="ic"><circle class="me1" r="8" /></g
    ></g>`;
  scaleIcons();
  if (T3 && T3.me) T3.me(ME.x, ME.y);
}
export function gpsStart() {
  if (watchId !== null) return;
  $('#bGps').style.color = '#1a73e8';
  firstFix = true;
  watchId = navigator.geolocation.watchPosition(
    onPos,
    e => {
      if (e.code === 1) {
        GPS_DENIED = true;
        toast('Localisation refusée : autorisez-la dans ' + GEO_HELP);
        // enregistrement en cours : on garde ce qui a été enregistré et on rend l'écran à sa veille normale
        REC = false;
        save(REC_KEY, '');
        trkFlush();
        wakeOff();
        $('#trkB').textContent = 'Démarrer';
        $('#trkB').classList.add('acc');
        gpsStop();
        return;
      }
      if (Date.now() - gpsErrT > 120000) {
        gpsErrT = Date.now();
        toast('Position indisponible pour le moment');
      }
    },
    { enableHighAccuracy: !ST.eco, maximumAge: ST.eco ? 30000 : 3000, timeout: 30000 }
  );
}
export function gpsStop() {
  if (REC) return;
  stopGuide();
  if (watchId !== null) navigator.geolocation.clearWatch(watchId);
  watchId = null;
  $('#bGps').style.color = '';
  setME(null);
  drawMe();
}
function onPos(pos) {
  GPS_DENIED = false;
  const c = pos.coords;
  if (!isFinite(c.latitude) || !isFinite(c.longitude)) return;
  const [x, y] = PRJ(c.longitude, c.latitude);
  setME({ x, y, acc: c.accuracy, t: pos.timestamp });
  drawMe();
  if (firstFix) {
    firstFix = false;
    if (x < X0 || x > X0 + VW || y < Y0 || y > Y0 + VH) toast('Vous êtes en dehors du domaine skiable');
    else if ($('#vMap').classList.contains('on')) focusOn(x, y, Math.max(k, 5));
  }
  if (REC) recPoint(pos);
  if (GUIDE) guideTick();
  retTick();
}
export function openMe() {
  if (!ME) return;
  $('#sheetBody').innerHTML = html`<h3><span class="bg-gps badge">GPS</span>Ma position</h3>
    <div class="meta">
      Précision ± ${Math.round(ME.acc)} m${HM ? ' · altitude ≈ ' + Math.round(zAt(ME.x, ME.y)) + ' m' : ''}
    </div>
    <div class="row">
      <button class="btn ghost" data-tact="rdv" data-id="me">Envoyer ma position à l'autre</button
      ><button class="btn ghost" data-act="mesave">Enregistrer ce point</button
      >${REC ? '' : raw('<button class="btn ghost" data-act="gpsoff">Arrêter le GPS</button>')}
    </div>`;
  $('#sheet').classList.add('on');
}
$('#bGps').onclick = () => {
  if (watchId === null) gpsStart();
  else if (ME) focusOn(ME.x, ME.y, Math.max(k, 5));
  else toast('Recherche de la position…');
};
const trkKey = d => 'tvi3.trk.' + d;
/* Trace du jour en cours d'enregistrement : gardée en mémoire et écrite dans le stockage par lots
 * (au plus toutes les 30 s, et dès que l'appli passe en arrière-plan ou s'arrête). Réécrire toute la
 * trace à chaque position, comme avant, coûtait de plus en plus cher au fil de la journée (batterie). */
let trkMem = null, // { d: jour, a: points }
  trkDirty = false,
  trkT = 0;
const TRK_EVERY = 15000; // au pire 15 s de points perdus si iOS ferme l'appli brutalement
// « enregistrement en cours aujourd'hui » : gardé pour reprendre si Safari recharge l'appli (arrière-plan,
// manque de mémoire, mise à jour). Contient le jour, pour ne jamais reprendre l'enregistrement de la veille.
const REC_KEY = 'tvi3.rec';
export function trkFlush() {
  if (!trkMem || !trkDirty) return true;
  if (!save(trkKey(trkMem.d), trkMem.a, true)) {
    if (!trkFlush.warned) {
      trkFlush.warned = 1;
      toast('Mémoire du téléphone pleine : supprimez une ancienne journée GPS dans Séjour');
    }
    return false;
  }
  trkDirty = false;
  trkT = Date.now();
  return true;
}
// oublie la trace en mémoire (après suppression, import ou « Tout effacer ») : relue depuis le stockage
export function trkForget(d) {
  if (trkMem && (!d || trkMem.d === d)) {
    trkMem = null;
    trkDirty = false;
  }
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) trkFlush();
});
window.addEventListener('pagehide', trkFlush);
export const trkLoad = d =>
  trkMem && trkMem.d === d
    ? trkMem.a.slice()
    : arr(load(trkKey(d), [])).filter(
        p => Array.isArray(p) && p.length >= 3 && p.every(v => typeof v === 'number' && isFinite(v))
      );
export function recPoint(pos) {
  const c = pos.coords;
  if (c.accuracy > 40) return;
  const [x, y] = PRJ(c.longitude, c.latitude);
  const sec = secOf(pos.timestamp);
  if (
    lastPt &&
    ((ST.eco && sec - lastPt[0] < 30) || (Math.hypot(x - lastPt[1], y - lastPt[2]) * 10 < 6 && sec - lastPt[0] < 20))
  )
    return;
  const p = [sec, +x.toFixed(1), +y.toFixed(1), Math.round(c.accuracy)];
  lastPt = p;
  const d = todayStr();
  if (!trkMem || trkMem.d !== d) {
    trkFlush(); // changement de jour : on termine d'écrire la trace de la veille
    trkMem = { d, a: trkLoad(d) };
    trkT = 0; // premier point de la journée écrit tout de suite
  }
  trkMem.a.push(p);
  trkDirty = true;
  if (Date.now() - trkT >= TRK_EVERY) trkFlush();
  if (trkMem.a.length % 5 === 0) renderTrkLive();
}
export async function recStart(resumed) {
  gpsStart();
  REC = true;
  lastPt = null;
  save(REC_KEY, todayStr());
  $('#trkB').textContent = 'Arrêter';
  $('#trkB').classList.remove('acc');
  await wakeOn();
  toast(
    resumed
      ? "Enregistrement GPS repris après la réouverture de l'appli"
      : ST.eco
        ? "Enregistrement démarré en économie de batterie : gardez l'écran allumé"
        : "Enregistrement démarré : gardez l'écran allumé"
  );
  renderTrkLive();
}
// au démarrage : reprend l'enregistrement du jour s'il n'avait pas été arrêté
function recResume() {
  const d = load(REC_KEY, '');
  if (!d) return;
  if (GEO && !GPS_DENIED && !SIM && d === todayStr()) recStart(true);
  else save(REC_KEY, '');
}
/* Écran toujours allumé pendant l'enregistrement. iOS relâche ce verrou dès que l'appli passe en arrière-plan :
 * on le reprend au retour. Un seul verrou à la fois : en redemander un sans rendre le précédent le laissait
 * actif après « Arrêter » (l'écran ne se mettait plus en veille, batterie vidée). */
export async function wakeOn() {
  if (!('wakeLock' in navigator) || (wakeL && !wakeL.released)) return;
  try {
    wakeL = await navigator.wakeLock.request('screen');
    if (!REC) wakeOff(); // arrêté pendant la demande
  } catch (e) {}
}
export function wakeOff() {
  try {
    wakeL && wakeL.release();
  } catch (e) {}
  wakeL = null;
}
// un seul écouteur pour toute la vie de l'appli (avant, chaque « Démarrer » en ajoutait un de plus)
document.addEventListener('visibilitychange', () => {
  if (REC && document.visibilityState === 'visible') wakeOn();
});
export async function recStop() {
  REC = false;
  save(REC_KEY, '');
  if (trkFlush()) trkForget(); // si la mémoire est pleine, la trace reste au moins affichée
  $('#trkB').textContent = 'Démarrer';
  $('#trkB').classList.add('acc');
  wakeOff();
  const n = await detectPistes(todayStr());
  toast(n ? `${n} piste${n > 1 ? 's' : ''} cochée${n > 1 ? 's' : ''} automatiquement` : 'Enregistrement arrêté');
  renderTrk();
  renderCarnet();
}
$('#trkB').onclick = () => {
  if (REC) recStop();
  // en mode essai, la date est fausse : une trace serait rangée au mauvais jour
  else if (SIM) toast("Mode essai : arrêtez-le (en haut de l'écran) pour enregistrer une vraie journée");
  else recStart();
};
export async function trkStats(pts) {
  await heights();
  let dist = 0,
    desc = 0,
    asc = 0,
    vmax = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1],
      b = pts[i];
    const d = Math.hypot(b[1] - a[1], b[2] - a[2]) * 10,
      dt = b[0] - a[0];
    if (dt <= 0 || dt > 600) continue;
    dist += d;
    const dz = zAt(b[1], b[2]) - zAt(a[1], a[2]);
    if (dz < 0) desc -= dz;
    else asc += dz;
  }
  const win = new Array(pts.length).fill(null);
  for (let i = 0, j = 0; i < pts.length; i++) {
    while (j < i && pts[i][0] - pts[j][0] > 12) j++;
    const dt = pts[i][0] - pts[j][0];
    if (dt >= 6) {
      const v = ((Math.hypot(pts[i][1] - pts[j][1], pts[i][2] - pts[j][2]) * 10) / dt) * 3.6;
      if (v < 130 && zAt(pts[i][1], pts[i][2]) < zAt(pts[j][1], pts[j][2])) win[i] = v;
    }
  }
  for (let i = 0, k = 0; i < pts.length; i++) {
    if (win[i] === null) continue;
    if (k <= i) k = i + 1;
    while (k < pts.length && pts[k][0] - pts[i][0] < 6) k++;
    if (k < pts.length && pts[k][0] - pts[i][0] <= 14 && win[k] !== null)
      vmax = Math.max(vmax, Math.min(win[i], win[k]));
  }
  return { dist, desc, asc, vmax, dur: pts.length ? pts[pts.length - 1][0] - pts[0][0] : 0 };
}
async function detectPistes(day) {
  const all = trkLoad(day);
  if (all.length < 10) return 0;
  try {
    await heights();
  } catch (e) {}
  const pts = all.filter((p, i) => !HM || i === 0 || zAt(p[1], p[2]) <= zAt(all[i - 1][1], all[i - 1][2]) + 1);
  const cell = new Set();
  pts.forEach(p => {
    for (let dx = -1; dx <= 1; dx++)
      for (let dy = -1; dy <= 1; dy++) cell.add(Math.floor(p[1] / 2.5 + dx) + ',' + Math.floor(p[2] / 2.5 + dy));
  });
  const nms = new Set();
  let n = 0;
  PI.forEach(p => {
    if (!p.n || done.has(p.id)) return;
    let tot = 0,
      hit = 0;
    p.s.forEach(s => {
      for (let i = 2; i < s.length; i += 2) {
        const L = Math.hypot(s[i] - s[i - 2], s[i + 1] - s[i - 1]);
        const m = Math.max(1, Math.round(L / 3));
        for (let k2 = 0; k2 < m; k2++) {
          const x = s[i - 2] + ((s[i] - s[i - 2]) * k2) / m,
            y = s[i - 1] + ((s[i + 1] - s[i - 1]) * k2) / m;
          tot++;
          if (cell.has(Math.floor(x / 2.5) + ',' + Math.floor(y / 2.5))) hit++;
        }
      }
    });
    if (tot > 5 && hit / tot >= 0.6) {
      done.add(p.id);
      DONEAT[p.id] = day;
      n++;
      nms.add((p.n || p.id) + '|' + p.c);
    }
  });
  if (n) {
    save('tvi3.doneAt', DONEAT);
    persist();
    drawDone();
    renderMe();
    renderList();
  }
  return nms.size;
}
// sous « Enregistrer ma journée » : dit si l'économie de batterie est active, sinon où l'activer
export function trkNote() {
  $('#trkNote').innerHTML =
    html`${"L'écran reste allumé pendant l'enregistrement : sur iPhone, une page web ne peut pas suivre le GPS écran verrouillé. Prévoyez une batterie externe. "}${
      ST.eco
        ? raw(
            '<b>Économie de batterie activée</b> : un point toutes les 30 s environ, assez pour la trace et le dénivelé.'
          )
        : raw(
            'Batterie qui baisse vite ? Activez <a href="#sReg" data-tact="readyset">l\'économie de batterie</a> : un point toutes les 30 s environ au lieu de quelques secondes.'
          )
    }`;
}
async function renderTrkLive() {
  // chiffres de l'enregistrement en cours seulement ; ceux du séjour sont en haut de l'écran Séjour
  $('#trkStats').hidden = !REC;
  if (!REC) return;
  const a = trkLoad(todayStr());
  const s = await trkStats(a);
  $('#trkStats').innerHTML = html`<div class="stat"><b>${km(s.dist)}</b><span>parcourus</span></div>
    <div class="stat bg-n"><b>${Math.round(s.desc)} m</b><span>de descente</span></div>
    <div class="stat bg-r"><b>${Math.round(s.vmax)}</b><span>km/h max</span></div>`;
  if (REC) showTrack(todayStr(), true);
}
export function trkDays() {
  const out = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k2 = localStorage.key(i);
      if (k2 && k2.startsWith('tvi3.trk.') && isDay(k2.slice(9))) out.push(k2.slice(9));
    }
  } catch (e) {}
  return out.sort().reverse();
}
export async function renderTrk() {
  if (!GEO) return;
  renderTrkLive();
}
export function showTrack(d, quiet) {
  const a = trkLoad(d);
  if (!a.length) return;
  const seg = [];
  a.forEach(p => seg.push(p[1], p[2]));
  $('#gTrk').innerHTML = html`<path class="trk" d="${pathOf([seg])}" />`;
  if (!quiet) {
    go('vMap');
    let x0 = 1e9,
      y0 = 1e9,
      x1 = -1e9,
      y1 = -1e9;
    a.forEach(p => {
      x0 = Math.min(x0, p[1]);
      x1 = Math.max(x1, p[1]);
      y0 = Math.min(y0, p[2]);
      y1 = Math.max(y1, p[2]);
    });
    fitBox(x0, y0, x1, y1);
  }
}
export async function gpx(d) {
  await heights();
  const a = trkLoad(d);
  const pts = a
    .map(p => {
      const [lo, la] = unPRJ(p[1], p[2]);
      // heure du point : secondes depuis minuit à Paris, converties en heure universelle pour le GPX
      const t = new Date(parisTime(d, p[0])).toISOString();
      return `<trkpt lat="${la.toFixed(6)}" lon="${lo.toFixed(6)}"><ele>${Math.round(zAt(p[1], p[2]))}</ele><time>${t}</time></trkpt>`;
    })
    .join('\n');
  const x = `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="Carte Tignes – Val d'Isère" xmlns="http://www.topografix.com/GPX/1/1"><trk><name>Ski ${d}</name><trkseg>\n${pts}\n</trkseg></trk></gpx>`;
  const f = new File([x], `ski-${d}.gpx`, { type: 'application/gpx+xml' });
  try {
    if (navigator.canShare && navigator.canShare({ files: [f] })) {
      await navigator.share({ files: [f], title: 'Ma journée de ski' });
      return;
    }
  } catch (e) {
    if (e.name === 'AbortError') return;
  }
  const u = URL.createObjectURL(f);
  const l = document.createElement('a');
  l.href = u;
  l.download = f.name;
  document.body.appendChild(l);
  l.click();
  l.remove();
  setTimeout(() => URL.revokeObjectURL(u), 5000);
}

/* ================= Partage d'un point ================= */
export async function shareXY(n, x, y) {
  const [lo, la] = unPRJ(x, y);
  const ll = la.toFixed(5) + ',' + lo.toFixed(5);
  const apple = `https://maps.apple.com/?ll=${ll}&q=${encodeURIComponent(n)}`;
  const url = HOSTED ? `${location.origin}${location.pathname}?pt=${ll}&n=${encodeURIComponent(n)}` : apple;
  const text = `${n} : ${ll}`;
  try {
    if (navigator.share) {
      await navigator.share({ title: n, text, url });
      return;
    }
  } catch (e) {
    if (e.name === 'AbortError') return;
  }
  try {
    await navigator.clipboard.writeText(text + ' ' + url);
    toast('Lien copié');
  } catch (e) {
    toast(text);
  }
}
// point ajouté par le dernier lien reçu : retiré si ce lien était un rendez-vous refusé (voir rdvInNo)
let shAdded = null;
export function shForget(id) {
  if (!id || id !== shAdded) return;
  shAdded = null;
  const i = mine.findIndex(m => m.id === id);
  if (i < 0) return;
  mine.splice(i, 1);
  persist();
  drawPoi();
  renderMe();
  fillPlaces();
}
function readShared() {
  try {
    const q = new URLSearchParams(location.search);
    const pt = q.get('pt');
    if (!pt) return;
    const [la, lo] = pt.split(',').map(Number);
    if (!isFinite(la) || !isFinite(lo)) return;
    const n = cut(q.get('n') || 'Point partagé', 40);
    const [x, y] = PRJ(lo, la);
    if (x < -3000 || x > 5000 || y < -3000 || y > 5000) {
      history.replaceState(null, '', location.pathname);
      toast('Point reçu hors du domaine skiable');
      return;
    }
    const id = 'sh' + Math.round(la * 1e5) + '_' + Math.round(lo * 1e5);
    if (!mine.some(m => m.id === id)) {
      mine.push({ id, n, t: 'rdv', x, y, own: 1, ts: 'reçu le ' + new Date().toLocaleDateString('fr-FR') });
      shAdded = id;
      persist();
      drawPoi();
      renderMe();
      fillPlaces();
    }
    history.replaceState(null, '', location.pathname);
    setTimeout(() => {
      if (RDV_IN) return;
      focusOn(x, y, 5);
      openSheet(id);
    }, 300);
  } catch (e) {
    logErr('Lien partagé illisible : ' + e.message, 'readShared');
  }
}

/* ================= Démarrage des extras ================= */
export function initExtras() {
  setDAY(
    Object.assign(
      { list: [], lunch: '', lt: '12:30', ld: 60, from: 'home:', dep: '09:00', snow: true },
      obj(load('tvi3.day', {}))
    )
  );
  DAY.list = arr(DAY.list)
    .filter(id => byId[id])
    .slice(0, 14);
  if (typeof DAY.from !== 'string') DAY.from = 'home:';
  if (typeof DAY.lunch !== 'string') DAY.lunch = '';
  if (!isHM(DAY.dep)) DAY.dep = '09:00';
  if (!isHM(DAY.lt)) DAY.lt = '12:30';
  DAY.ld = pick(+DAY.ld, [45, 60, 90], 60);
  DAY.snow = DAY.snow !== false;
  if (GEO) {
    $('#bGps').hidden = false;
    $('#gpsCard').hidden = false;
  }

  recResume();
  heights().catch(() => {});
  renderWx();
  if (HOSTED && navigator.onLine && (!WX || Date.now() - WX.t > 3600e3)) fetchWx();
  window.addEventListener('online', () => {
    if (!WX || Date.now() - WX.t > 3600e3) fetchWx();
  });
  rdvRead();
  readShared();
  swRegister(); // mise à jour de l'appli : js/15-outils-ski.js
}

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
function stopGuide() {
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
async function guideTick() {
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
  $('#gIco').style.background = st.kind === 'p' ? CC[st.c] : st.kind === 'bus' ? '#6d8b74' : 'var(--head)';
  $('#gIco').textContent = st.kind === 'p' ? CN[st.c][0] : st.kind === 'bus' ? 'Bus' : st.up ? '↑' : '↓';
  $('#gTxt').textContent = verb(st);
  $('#gSub').textContent =
    `${rem < 1000 ? Math.round(rem / 10) * 10 + ' m' : km(rem)} sur cette étape · arrivée vers ${fmt(nowMin() + remSec / 60)}`;
  const nx = g.steps[si + 1];
  $('#gNext').textContent = nx ? 'Ensuite : ' + verb(nx) : 'Ensuite : arrivée';
  if ($('#vMap').classList.contains('on') && Date.now() - userMoved > 15000) focusOn(ME.x, ME.y, Math.max(k, 5));
}

/* ================= Alerte retour automatique ================= */
let retLast = 0,
  retWarned = {};
async function retTick(force) {
  if (!GEO || !ME) return;
  const now = nowMin();
  if (!force && Date.now() - retLast < 55000) return;
  retLast = Date.now();
  const p = $('#retPill');
  // de 2 h après l'ouverture des pistes jusqu'à 2 h 15 après la fermeture réglée (16:45 → 19:00)
  if (now < OPEN + 120 || now > toMin(ST.close) + 135 || ME.x < X0 || ME.x > X0 + VW || ME.y < Y0 || ME.y > Y0 + VH) {
    p.hidden = true;
    return;
  }
  const G = await graphOr();
  if (!G || !ME) return;
  const src = nearK(G, ME.x, ME.y),
    dst = placeNodes(G, 'home:');
  if (dst.some(d => Math.hypot(G.X[2 * d] - ME.x, G.X[2 * d + 1] - ME.y) < 30)) {
    p.hidden = true;
    return;
  }
  const D = latestDep(G, src, dst, ST.lvl);
  if (!D) {
    p.hidden = true;
    return;
  }
  let txt,
    cls = '',
    left;
  if (D.free) {
    txt = `Retour : ${dur(D.skiT)} à skis, sans remontée`;
    left = 999;
  } else if (D.ski !== null && D.ski >= now) {
    left = D.ski - now;
    txt =
      left <= 1
        ? `Retour : partez maintenant (avant ${fmt(D.ski)})`
        : `Retour : partir avant ${fmt(D.ski)} · ${dur(left * 60)}`;
    cls = left <= 15 ? 'late' : left <= 30 ? 'warn' : '';
  } else if (D.bus !== null && D.bus >= now) {
    left = D.bus - now;
    txt = `Liaison ratée : train violet, partir avant ${fmt(D.bus)}`;
    cls = 'late';
  } else {
    txt = 'Retour difficile : appelez une navette ou un taxi';
    cls = 'late';
    left = -1;
  }
  p.textContent = txt;
  p.className = 'retpill ' + cls;
  p.hidden = false;
  // une seule alerte même si l'appli est ouverte tard (à 10 min, les seuils 30 et 15 min sont passés tous les deux)
  const day = todayStr(),
    due = [30, 15].filter(th => left >= 0 && left <= th && !retWarned[day + th]);
  if (due.length) {
    due.forEach(th => (retWarned[day + th] = 1));
    retAlert(left, txt);
  }
}
/* Alerte qui reste à l'écran jusqu'à « J'ai vu » (un message de 3 s passe inaperçu sur les pistes),
 * avec un bip et une vibration quand le téléphone le permet. Limite d'une page web : l'appli doit être
 * ouverte, GPS allumé. iPhone : pas de vibration, et le bip se tait si le téléphone est en silencieux. */
export function retAlert(left, txt) {
  $('#retAT').textContent = `Plus que ${left} min pour repartir vers la maison`;
  $('#retAS').textContent = txt;
  $('#retAlert').hidden = false;
  try {
    navigator.vibrate && navigator.vibrate([300, 150, 300]);
  } catch (e) {}
  beep();
}
$('#retAOk').onclick = () => ($('#retAlert').hidden = true);
$('#retAGo').onclick = () => {
  $('#retAlert').hidden = true;
  $('#retPill').onclick();
};
// le son n'est permis qu'après un geste de l'utilisateur : on prépare l'audio au premier appui
let AUD = null;
document.addEventListener(
  'pointerdown',
  () => {
    try {
      if (!AUD && (window.AudioContext || window.webkitAudioContext))
        AUD = new (window.AudioContext || window.webkitAudioContext)();
      if (AUD && AUD.state === 'suspended') AUD.resume();
    } catch (e) {}
  },
  { capture: true }
);
function beep() {
  try {
    if (!AUD) return;
    const t = AUD.currentTime;
    [0, 0.35, 0.7].forEach(d => {
      const o = AUD.createOscillator(),
        g = AUD.createGain();
      o.frequency.value = 880;
      g.gain.setValueAtTime(0.0001, t + d);
      g.gain.exponentialRampToValueAtTime(0.4, t + d + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.25);
      o.connect(g).connect(AUD.destination);
      o.start(t + d);
      o.stop(t + d + 0.3);
    });
  } catch (e) {}
}
$('#retPill').onclick = () => {
  extraOpt.from = null;
  fillPlaces();
  $('#rFrom').value = 'gps:';
  $('#rTo').value = 'home:';
  setDep(nowMin());
  go('vToday');
  itMode('A');
  routeNow();
};
setInterval(() => retTick(), 60000);

/* ================= SOS ================= */
export function nearestPiste(x, y) {
  let b = null,
    bd = 1e9;
  PI.forEach(p =>
    p.s.forEach(s => {
      for (let i = 0; i < s.length; i += 2) {
        const d = Math.hypot(s[i] - x, s[i + 1] - y);
        if (d < bd) {
          bd = d;
          b = p;
        }
      }
    })
  );
  return { p: b, d: bd * 10 };
}
function nearestLift(x, y) {
  let b = null,
    bd = 1e9;
  LI.forEach(l => {
    if (l.t === 'Tapis' || l.hide) return;
    for (let i = 0; i < l.s.length; i += 2) {
      const d = Math.hypot(l.s[i] - x, l.s[i + 1] - y);
      if (d < bd) {
        bd = d;
        b = l;
      }
    }
  });
  return { l: b, d: bd * 10 };
}
const dms = (v, p, n) => {
  const a = Math.abs(v),
    d = Math.floor(a),
    m = Math.floor((a - d) * 60),
    s = ((a - d) * 60 - m) * 60;
  return `${d}°${String(m).padStart(2, '0')}′${s.toFixed(1).padStart(4, '0')}″ ${v >= 0 ? p : n}`;
};
export async function renderSos() {
  const o = $('#sosPos');
  if (!GEO) {
    o.innerHTML = raw(
      "<p>La position GPS n'est pas disponible ici (ouvrez la carte depuis son adresse en https ou depuis l'icône installée). Donnez aux secours le nom de la piste et le numéro de la balise la plus proche.</p>"
    );
    return;
  }
  if (!ME && GPS_DENIED) {
    o.innerHTML = html`<p>
        La localisation est refusée pour ce site. Donnez aux secours le nom de la piste et le numéro de la balise la
        plus proche, ou autorisez la position (${GEO_HELP}) puis touchez Réessayer.
      </p>
      <button class="btn ghost" id="sosRetry">Réessayer</button>`;
    $('#sosRetry').onclick = () => {
      GPS_DENIED = false;
      renderSos();
    };
    return;
  }
  if (!ME) {
    gpsStart();
    o.innerHTML = raw(
      "<p>Recherche de votre position… Si rien ne s'affiche, vérifiez que la localisation est autorisée pour Safari.</p>"
    );
    setTimeout(() => {
      if ($('#vSos').classList.contains('on')) renderSos();
    }, 4000);
    return;
  }
  await heights();
  const [lo, la] = unPRJ(ME.x, ME.y);
  const np = nearestPiste(ME.x, ME.y),
    nl = nearestLift(ME.x, ME.y);
  const z = Math.round(zAt(ME.x, ME.y));
  const secs = PO.filter(o => o.t === 'serv' && o.sv.includes('sec'))
    .map(o => ({ o, d: Math.hypot(o.x - ME.x, o.y - ME.y) * 10 }))
    .sort((a, b) => a.d - b.d);
  const ps = secs[0];
  // position ancienne (GPS qui ne capte plus, sous un abri, en forêt…) : on le dit, aux secours aussi
  const age = Math.floor((Date.now() - ME.t) / 60000),
    old = isFinite(age) && age >= 2;
  const pz =
    np.p && np.d < 150
      ? `${np.p.n || 'piste ' + CN[np.p.c].toLowerCase() + ' sans nom'} (${CN[np.p.c].toLowerCase()}) à ${Math.round(np.d)} m`
      : 'hors piste';
  const msg = `URGENCE ski. Position${old ? ` relevée il y a ${age} min` : ''} : ${la.toFixed(5)}, ${lo.toFixed(5)} (±${Math.round(ME.acc)} m), altitude ≈ ${z} m. Près de : ${pz}${nl.l ? ', remontée ' + nl.l.n + ' à ' + Math.round(nl.d) + ' m' : ''}. Domaine Tignes – Val d'Isère. https://maps.apple.com/?ll=${la.toFixed(5)},${lo.toFixed(5)}`;
  o.innerHTML = html`<p class="fs18 my4">
      <b>${la.toFixed(5)}, ${lo.toFixed(5)}</b><br /><span class="small"
        >${dms(la, 'N', 'S')} · ${dms(lo, 'E', 'O')} · précision ± ${Math.round(ME.acc)} m</span
      >
    </p>
    <p>
      Altitude ≈ <b>${z} m</b><br />Piste :
      <b>${pz}</b
      >${nl.l ? html`<br />Remontée la plus proche : <b>${nl.l.n}</b> à ${Math.round(nl.d)} m` : ''}${ps ? html`<br />Poste de secours le plus proche : <b>${ps.o.n}</b> à ${km(ps.d)}` : ''}
    </p>
    ${old ? html`<div class="warn">Position relevée il y a ${age} min : le GPS ne capte plus. Mettez-vous à découvert si possible, puis touchez Actualiser.</div>` : ''}
    <div class="row">
      <a
        class="ibtn nodeco btn acc"
        href="sms:${IOS || /Macintosh/.test(navigator.userAgent) ? '&' : '?'}body=${encodeURIComponent(msg)}"
        >Envoyer par SMS</a
      ><button class="btn ghost" id="sosShare">Partager</button
      ><button class="btn ghost" id="sosRef">Actualiser</button>
    </div>
    <p class="small">
      Regardez aussi le numéro sur la balise de piste la plus proche : c'est ce que les secours demandent en premier.
    </p>`;
  $('#sosShare').onclick = async () => {
    try {
      if (navigator.share) {
        await navigator.share({ text: msg });
        return;
      }
    } catch (e) {
      if (e.name === 'AbortError') return;
    }
    try {
      await navigator.clipboard.writeText(msg);
      toast('Message copié');
    } catch (e) {
      // en urgence, ne jamais rester sans réponse
      toast("Partage impossible : lisez ou recopiez la position affichée à l'écran");
    }
  };
  $('#sosRef').onclick = renderSos;
}

// modifiées depuis d'autres fichiers (un import ne peut pas être réaffecté)
export const setREC = v => (REC = v);
export const setWatchId = v => (watchId = v);
