/*
 * Traces GPS enregistrées : statistiques, pistes reconnues, affichage sur la carte, export GPX.
 */
import { ecouter, signaler } from '../base/evenements.js';
import { $, avertir, brut, distanceTexte, estJour, GPS_DISPONIBLE, html } from '../base/outils.js';
import { cles, ecrire } from '../base/stockage.js';
import { aujourdhui, DECALAGE_ESSAI, heureParis } from '../base/temps.js';
import { cadrer } from '../carte/deplacement.js';
import { dessinerFaites } from '../carte/dessin.js';
import { cheminSvg } from '../carte/geometrie.js';
import { altitudeEn, ALTITUDES, altitudes, deprojeter } from '../carte/relief.js';
import { afficherEcran, quandEcran } from '../ecrans/navigation.js';
import { enregistrerChoix, faites, FAITES_LE, PISTES, REGLAGES } from '../etat.js';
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
export async function statsTrace(pts) {
  await altitudes();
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
async function reconnaitrePistes(day) {
  const all = lireTrace(day);
  if (all.length < 10) return 0;
  try {
    await altitudes();
  } catch (e) {}
  const pts = all.filter(
    (p, i) => !ALTITUDES || i === 0 || altitudeEn(p[1], p[2]) <= altitudeEn(all[i - 1][1], all[i - 1][2]) + 1
  );
  const cell = new Set();
  pts.forEach(p => {
    for (let dx = -1; dx <= 1; dx++)
      for (let dy = -1; dy <= 1; dy++) cell.add(Math.floor(p[1] / 2.5 + dx) + ',' + Math.floor(p[2] / 2.5 + dy));
  });
  const nms = new Set();
  let n = 0;
  PISTES.forEach(p => {
    if (!p.n || faites.has(p.id)) return;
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
// sous « Enregistrer ma journée » : dit si l'économie de batterie est active, sinon où l'activer
export function noteEnregistrement() {
  $('#trkNote').innerHTML =
    html`${"L'écran reste allumé pendant l'enregistrement : sur iPhone, une page web ne peut pas suivre le GPS écran verrouillé. Prévoyez une batterie externe. "}${
      REGLAGES.eco
        ? brut(
            '<b>Économie de batterie activée</b> : un point toutes les 30 s environ, assez pour la trace et le dénivelé.'
          )
        : brut(
            'Batterie qui baisse vite ? Activez <a href="#sReg" data-tact="readyset">l\'économie de batterie</a> : un point toutes les 30 s environ au lieu de quelques secondes.'
          )
    }`;
}
async function afficherTraceEnCours() {
  // chiffres de l'enregistrement en cours seulement ; ceux du séjour sont en haut de l'écran Séjour
  $('#trkStats').hidden = !ENREGISTREMENT;
  if (!ENREGISTREMENT) return;
  const a = lireTrace(aujourdhui());
  const s = await statsTrace(a);
  $('#trkStats').innerHTML = html`<div class="stat"><b>${distanceTexte(s.dist)}</b><span>parcourus</span></div>
    <div class="stat bg-n"><b>${Math.round(s.desc)} m</b><span>de descente</span></div>
    <div class="stat bg-r"><b>${Math.round(s.vmax)}</b><span>km/h max</span></div>`;
  if (ENREGISTREMENT) montrerTrace(aujourdhui(), true);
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
export function montrerTrace(d, quiet) {
  const a = lireTrace(d);
  if (!a.length) return;
  const seg = [];
  a.forEach(p => seg.push(p[1], p[2]));
  $('#gTrk').innerHTML = html`<path class="trk" d="${cheminSvg([seg])}" />`;
  if (!quiet) {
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
}
export async function exporterGpx(d) {
  await altitudes();
  const a = lireTrace(d);
  const pts = a
    .map(p => {
      const [lo, la] = deprojeter(p[1], p[2]);
      // heure du point : secondes depuis minuit à Paris, converties en heure universelle pour le GPX
      const t = new Date(heureParis(d, p[0])).toISOString();
      return `<trkpt lat="${la.toFixed(6)}" lon="${lo.toFixed(6)}"><ele>${Math.round(altitudeEn(p[1], p[2]))}</ele><time>${t}</time></trkpt>`;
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
}
// bouton « Démarrer » de la Séjour et « Trace » de la carte : la même action
function basculerTrace() {
  if (ENREGISTREMENT) arreterEnregistrement();
  // en mode essai, la date est fausse : une trace serait rangée au mauvais jour
  else if (DECALAGE_ESSAI) avertir("Mode essai : arrêtez-le (en haut de l'écran) pour enregistrer une vraie journée");
  else demarrerEnregistrement();
}
$('#trkB').onclick = basculerTrace;
$('#trkMap').onclick = basculerTrace;
ecouter('trace-en-cours', afficherTraceEnCours);
