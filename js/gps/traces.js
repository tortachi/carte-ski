// @ts-check
/*
 * Traces GPS enregistrées : statistiques, pistes reconnues, affichage sur la carte, export GPX.
 */
import { ecouter, signaler } from '../base/evenements.js';
import { $, avertir, estJour, GPS_DISPONIBLE, html } from '../base/outils.js';
import { cles, ecrire } from '../base/stockage.js';
import { aujourdhui, DECALAGE_ESSAI, heureParis } from '../base/temps.js';
import { cadrer } from '../carte/deplacement.js';
import { dessinerFaites } from '../carte/dessin.js';
import { cheminSvg } from '../carte/geometrie.js';
import { altitudeEn, ALTITUDES, altitudes, deprojeter } from '../carte/relief.js';
import { afficherEcran, quandEcran } from '../ecrans/navigation.js';
import { enregistrerChoix, faites, FAITES_LE, PISTES } from '../etat.js';
import {
  changerENREGISTREMENT,
  CLE_ENREGISTREMENT,
  demarrerEnregistrement,
  ecrireTrace,
  ENREGISTREMENT,
  liberEcran,
  lireTrace,
  majBoutonsTrace,
  oublierTrace
} from './suivi.js';
/** @typedef {import('./trace-stockage.js').PointTrace} PointTrace */
/** @param {PointTrace[]} pts */
export async function statsTrace(pts) {
  await altitudes().catch(() => {}); // relief absent : distance et durée quand même, dénivelé et vitesse à zéro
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
    const dz = altitudeEn(b[1], b[2]) - altitudeEn(a[1], a[2]);
    if (dz < 0) desc -= dz;
    else asc += dz;
  }
  const win = new Array(pts.length).fill(null);
  for (let i = 0, j = 0; i < pts.length; i++) {
    while (j < i && pts[i][0] - pts[j][0] > 12) j++;
    const dt = pts[i][0] - pts[j][0];
    if (dt >= 6) {
      const v = ((Math.hypot(pts[i][1] - pts[j][1], pts[i][2] - pts[j][2]) * 10) / dt) * 3.6;
      if (v < 130 && altitudeEn(pts[i][1], pts[i][2]) < altitudeEn(pts[j][1], pts[j][2])) win[i] = v;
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
const ECART_COMBLE = 20; // secondes : au-delà, on ne devine pas le chemin suivi
/** @type {(day: string) => Promise<any>} */
async function reconnaitrePistes(day) {
  const all = lireTrace(day);
  if (all.length < 4) return 0;
  try {
    await altitudes();
  } catch (e) {}
  // cases de 25 m traversées en descendant, avec leurs voisines
  const cell = new Set();
  const passer = (/** @type {number} */ x, /** @type {number} */ y) => {
    for (let dx = -1; dx <= 1; dx++)
      for (let dy = -1; dy <= 1; dy++) cell.add(Math.floor(x / 2.5 + dx) + ',' + Math.floor(y / 2.5 + dy));
  };
  all.forEach((/** @type {PointTrace} */ [t, x, y], /** @type {number} */ i) => {
    if (!i) return passer(x, y);
    const [t0, x0, y0] = all[i - 1];
    if (ALTITUDES && altitudeEn(x, y) > altitudeEn(x0, y0) + 1) return; // remontée
    // points espacés (mode économie, GPS lent) : on compte aussi le chemin entre les deux
    const n = t - t0 <= ECART_COMBLE ? Math.max(1, Math.ceil(Math.hypot(x - x0, y - y0) / 2.5)) : 1;
    for (let k = 1; k <= n; k++) passer(x0 + ((x - x0) * k) / n, y0 + ((y - y0) * k) / n);
  });
  const nms = new Set();
  let n = 0;
  PISTES.forEach(p => {
    if (!p.n || faites.has(p.id)) return;
    let tot = 0,
      hit = 0;
    p.s.forEach((/** @type {number[]} */ s) => {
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
      faites.add(p.id);
      FAITES_LE[p.id] = day;
      n++;
      nms.add((p.n || p.id) + '|' + p.c);
    }
  });
  if (n) {
    ecrire('tvi3.doneAt', FAITES_LE);
    enregistrerChoix();
    dessinerFaites();
    signaler('sejour');
    signaler('liste');
  }
  return nms.size;
}
async function afficherTraceEnCours() {
  if (!ENREGISTREMENT) return;
  dessinerTrace(aujourdhui(), lireTrace(aujourdhui()));
}
// Trace dessinée par morceaux de 200 points (le dernier point d'un morceau commence le suivant). Pendant
// l'enregistrement, seul le dernier morceau change : tout redessiner coûtait de plus en plus cher au fil de la journée.
const MORCEAU = 200;
/** @type {(d: string, a: PointTrace[], entiere?: boolean) => void} */
function dessinerTrace(d, a, entiere) {
  if (!a.length) return;
  const g = $('#gTrk'),
    garde = !entiere && g.dataset.jour === d && Number(g.dataset.points) <= a.length;
  if (!garde) g.innerHTML = '';
  g.dataset.jour = d;
  g.dataset.points = String(a.length);
  for (let i = Math.max(0, g.childElementCount - 1); !i || i * MORCEAU < a.length - 1; i++) {
    const chemin = cheminSvg([a.slice(i * MORCEAU, (i + 1) * MORCEAU + 1).flatMap(p => [p[1], p[2]])]);
    if (g.children[i]) g.children[i].setAttribute('d', chemin);
    else g.insertAdjacentHTML('beforeend', html`<path class="trk" d="${chemin}" />`);
  }
}
export function joursAvecTrace() {
  const out = [];
  for (const k2 of cles()) if (k2.startsWith('tvi3.trk.') && estJour(k2.slice(9))) out.push(k2.slice(9));
  return out.sort().reverse();
}
export async function afficherTraces() {
  if (!GPS_DISPONIBLE) return;
  afficherTraceEnCours();
}
/** @type {(d: string) => void} */
export function montrerTrace(d) {
  const a = lireTrace(d);
  if (!a.length) return;
  dessinerTrace(d, a, true);
  afficherEcran('vMap');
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
  cadrer(x0, y0, x1, y1);
}
/** @type {(d: string) => Promise<void>} */
export async function exporterGpx(d) {
  await altitudes().catch(() => avertir('Relief pas encore chargé : fichier GPX sans les altitudes'));
  const a = lireTrace(d);
  const pts = a
    .map(p => {
      const [lo, la] = deprojeter(p[1], p[2]);
      // heure du point : secondes depuis minuit à Paris, converties en heure universelle pour le GPX
      const t = new Date(heureParis(d, p[0])).toISOString();
      return `<trkpt lat="${la.toFixed(6)}" lon="${lo.toFixed(6)}">${ALTITUDES ? `<ele>${Math.round(altitudeEn(p[1], p[2]))}</ele>` : ''}<time>${t}</time></trkpt>`;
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
quandEcran('vMe', afficherTraces);
// Arrêter l'enregistrement de la journée (démarré par demarrerEnregistrement, dans gps/suivi.js)
export async function arreterEnregistrement() {
  changerENREGISTREMENT(false);
  ecrire(CLE_ENREGISTREMENT, '');
  if (ecrireTrace()) oublierTrace(); // si la mémoire est pleine, la trace reste au moins affichée
  majBoutonsTrace();
  liberEcran();
  const n = await reconnaitrePistes(aujourdhui());
  avertir(n ? `${n} piste${n > 1 ? 's' : ''} cochée${n > 1 ? 's' : ''} automatiquement` : 'Enregistrement arrêté');
  afficherTraces();
  signaler('carnet');
  signaler('trace-finie');
}
// bouton « Trace » de la carte : démarrer ou arrêter l'enregistrement
function basculerTrace() {
  if (ENREGISTREMENT) arreterEnregistrement();
  // en mode essai, la date est fausse : une trace serait rangée au mauvais jour
  else if (DECALAGE_ESSAI) avertir("Mode essai : arrêtez-le (en haut de l'écran) pour enregistrer une vraie journée");
  else demarrerEnregistrement();
}
ecouter('trace-en-cours', afficherTraceEnCours);
// Traces GPS : bouton de tracé (posé une fois par initialiserTraces(), appelée par js/main.js)
export function initialiserTraces() {
  $('#trkMap').onclick = basculerTrace;
}
