// @ts-check
/*
 * « Revoir la journée » : la trace d'un jour rejouée sur la carte, avec l'heure, la vitesse, l'altitude et la piste.
 * Une minute environ pour une journée ; un curseur va à n'importe quel moment.
 */
import { ecouter } from '../base/evenements.js';
import { $, avertir, heureTexte, html } from '../base/outils.js';
import { cheminSvg } from '../carte/geometrie.js';
import { altitudeEn, ALTITUDES, altitudes } from '../carte/relief.js';
import { GUIDAGE, PISTES } from '../etat.js';
import { filmer, imageDuFilm } from '../logique/revoir.js';
import { casesDesPistes, CASE } from '../logique/rythme.js';
import { montrerTrace } from './traces.js';
import { lireTrace } from './trace-stockage.js';

const TRAINEE = 40; // points gardés derrière le skieur
/** Lecture en cours. f : avancement de 0 à 1 ; dernier : heure de la dernière image. @type {{ film: import('../logique/revoir.js').Film, f: number, joue: boolean, dernier: number, raf: number } | null} */
let lecture = null;
let vitesse = 1;
/** Pistes rangées par cases : calculées à la première lecture. @type {Map<string, number> | null} */
let cases = null;

/** Nom de la piste descendue à cet endroit ; vide en montée, où le téléphérique passe au-dessus des pistes. @type {(points: import('../logique/revoir.js').Film['points'], i: number) => string} */
function pisteDe(points, i) {
  const a = points[Math.max(0, i - 3)],
    b = points[Math.min(points.length - 1, i + 3)];
  if (!ALTITUDES || altitudeEn(a[1], a[2]) - altitudeEn(b[1], b[2]) < 5) return '';
  const k = cases?.get(Math.floor(points[i][1] / CASE) + ',' + Math.floor(points[i][2] / CASE));
  return (k !== undefined && PISTES[k]?.n) || '';
}
function dessiner() {
  if (!lecture) return;
  const { film, f } = lecture,
    { i, sec, x, y, kmh } = imageDuFilm(film, f);
  const trainee = film.points.slice(Math.max(0, i - TRAINEE), i + 1).flatMap(p => [p[1], p[2]]),
    // longueur nulle et bout rond : un disque de même taille à tous les zooms
    ici = `M${x.toFixed(1)} ${y.toFixed(1)}h0`;
  $('#gRevoir').innerHTML = html`<path class="rv" d="${cheminSvg([[...trainee, x, y]])}" /><path
      class="rv0"
      d="${ici}"
    /><path class="rv1" d="${ici}" />`;
  const alt = ALTITUDES ? Math.round(altitudeEn(x, y) / 10) * 10 : 0;
  $('#rvTxt').textContent = [
    heureTexte(sec / 60),
    kmh === null ? '' : Math.round(kmh) + ' km/h',
    alt ? alt.toLocaleString('fr-FR') + ' m' : ''
  ]
    .filter(Boolean)
    .join(' · ');
  $('#rvPiste').textContent = pisteDe(film.points, i);
  $('#rvPos').value = String(Math.round(f * 1000));
  $('#rvPos').setAttribute('aria-valuetext', heureTexte(sec / 60));
}
/** @param {boolean} joue */
function jouer(joue) {
  if (!lecture) return;
  cancelAnimationFrame(lecture.raf);
  // au bout, « Lire » repart du début
  if (joue && lecture.f >= 1) lecture.f = 0;
  lecture.joue = joue;
  lecture.dernier = performance.now();
  $('#rvP').textContent = joue ? 'Pause' : 'Lire';
  if (joue) lecture.raf = requestAnimationFrame(image);
}
/** @param {number} maintenant */
function image(maintenant) {
  if (!lecture?.joue) return;
  const dt = Math.min(0.1, Math.max(0, (maintenant - lecture.dernier) / 1000));
  lecture.dernier = maintenant;
  lecture.f = Math.min(1, lecture.f + (dt * vitesse) / lecture.film.duree);
  dessiner();
  if (lecture.f >= 1) jouer(false);
  else lecture.raf = requestAnimationFrame(image);
}
export function arreterRevoir() {
  if (!lecture) return;
  cancelAnimationFrame(lecture.raf);
  lecture = null;
  $('#gRevoir').innerHTML = '';
  $('#revoir').classList.remove('on');
}
/** @param {string} d jour, AAAA-MM-JJ */
export async function revoirJournee(d) {
  arreterRevoir();
  const film = filmer(lireTrace(d));
  if (!film) return avertir('Trace trop courte pour être rejouée');
  if (GUIDAGE) return avertir('Arrêtez d’abord le guidage');
  montrerTrace(d);
  cases ??= casesDesPistes(/** @type {any} */ (PISTES));
  $('#revoir').classList.add('on');
  lecture = { film, f: 0, joue: false, dernier: 0, raf: 0 };
  dessiner();
  // « Réduire les animations » : rien ne bouge seul, le curseur suffit
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) jouer(true);
  await altitudes().catch(() => {}); // sans relief : heure et vitesse seulement
  dessiner();
}
// Boutons de la barre (posés une fois par initialiserRevoir(), appelée par js/main.js)
export function initialiserRevoir() {
  $('#rvX').onclick = arreterRevoir;
  $('#rvP').onclick = () => jouer(!lecture?.joue);
  $('#rvS').onclick = () => {
    vitesse = vitesse >= 4 ? 1 : vitesse * 2;
    $('#rvS').textContent = '×' + vitesse;
    $('#rvS').setAttribute('aria-label', `Vitesse : fois ${vitesse}, toucher pour changer`);
  };
  $('#rvPos').oninput = (/** @type {any} */ e) => {
    if (!lecture) return;
    jouer(false);
    lecture.f = Number(e.target.value) / 1000;
    dessiner();
  };
  // écran quitté, ou guidage lancé : la barre ne reste pas par-dessus
  ecouter('ecran', () => $('#vMap').classList.contains('on') || arreterRevoir());
  ecouter('position', () => GUIDAGE && arreterRevoir());
  document.addEventListener('visibilitychange', () => document.hidden && jouer(false));
}
