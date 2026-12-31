// @ts-check
/*
 * Météo Open-Meteo à trois altitudes : téléchargement, cache, valeurs heure par heure, alertes.
 */
import { signaler } from '../base/evenements.js';
import { $, avertir, brut, EN_LIGNE_HTTPS, html } from '../base/outils.js';
import { ecrire, lire } from '../base/stockage.js';
import { aujourdhui, demain, minutesMaintenant } from '../base/temps.js';

/* ================= Météo (Open-Meteo, version installée) ================= */
/** @type {[nom: string, lat: number, lon: number, alt: number][]} */
export const POINTS_METEO = [
  ['Village · 1850 m', 45.4486, 6.979, 1850],
  ['Bellevarde · 2830 m', 45.4452, 6.9511, 2827],
  ['Grande Motte · 3450 m', 45.4136, 6.8746, 3456]
];
/** Valeurs heure par heure demandées à Open-Meteo. @typedef {'temperature_2m'|'wind_speed_10m'|'wind_gusts_10m'|'cloud_cover'|'visibility'|'freezing_level_height'|'snowfall'|'weather_code'|'wind_direction_10m'|'uv_index'} ValeurMeteo */
/** Prévision d'une altitude : heures et valeurs dans le même ordre ; _ix : rang de chaque heure, calculé une fois. @typedef {Record<ValeurMeteo, (number | null)[]> & { time: string[], _ix?: Map<string, number> }} HeuresMeteo */
/** t : heure du téléchargement (ms) ; d : une prévision par point de POINTS_METEO. @typedef {{ t: number, d: HeuresMeteo[] }} Meteo */
/** @type {(w: any) => boolean} */
const meteoValide = w =>
  !!w &&
  isFinite(w.t) &&
  Array.isArray(w.d) &&
  w.d.length === 3 &&
  w.d.every(
    (/** @type {any} */ h) =>
      h &&
      Array.isArray(h.time) &&
      [
        'temperature_2m',
        'wind_speed_10m',
        'wind_gusts_10m',
        'cloud_cover',
        'visibility',
        'freezing_level_height',
        'snowfall',
        'weather_code'
      ].every(k2 => Array.isArray(h[k2]))
  );
/** Dernière prévision reçue ou gardée. @type {Meteo | null} */
export let METEO = null;
export let meteoEnCours = false,
  echecMeteo = ''; // pourquoi le dernier téléchargement a échoué ('' : pas d'échec)
// météo gardée de la dernière fois : relue au démarrage, une fois le stockage ouvert (js/demarrage.js)
export function chargerMeteo() {
  METEO = lire('tvi3.wx', null);
  if (!meteoValide(METEO)) METEO = null;
}
chargerMeteo();
// Codes météo libelleTemps d'Open-Meteo : chaque libellé vaut pour les codes jusqu'à « max » (tableau trié)
/** @type {[max: number, libelle: string][]} */
const LIBELLES_TEMPS = [
  [0, 'Grand soleil'],
  [1, 'Peu nuageux'],
  [2, 'Nuageux'],
  [3, 'Couvert'],
  [48, 'Brouillard'],
  [57, 'Bruine'],
  [67, 'Pluie'],
  [77, 'Neige'],
  [82, 'Averses'],
  [86, 'Averses de neige']
];
/** @type {(c: number | null | undefined) => string} */
export const libelleTemps = c => {
  if (c === null || c === undefined) return '';
  const l = LIBELLES_TEMPS.find(([max]) => c <= max);
  return l ? l[1] : 'Orage';
};
// Couverture nuageuse (%) en mots : mots[0] sous 25 %, mots[1] sous 55 %, mots[2] sous 85 %, sinon mots[3]
/** @type {<T>(c: number, mots: T[]) => T} */
export const ciel = (c, mots) => {
  if (c < 25) return mots[0];
  if (c < 55) return mots[1];
  return c < 85 ? mots[2] : mots[3];
};
// version courte de la bande heure par heure (seuils historiques : soleil < 25 %, nuages < 70 %)
/** @type {(c: number | null) => string} */
const cielCourt = c => {
  if (c === null) return '—';
  if (c < 25) return 'soleil';
  return c < 70 ? 'nuages' : 'couvert';
};
/** manual : demandé par le bouton (un échec est alors annoncé). @type {(manual?: boolean) => Promise<void>} */
export async function telechargerMeteo(manual) {
  if (!EN_LIGNE_HTTPS || meteoEnCours) return;
  meteoEnCours = true;
  if (METEO) texteBoutonMeteo('Mise à jour…');
  else afficherMeteo(); // squelette à la place de la carte vide
  // en montagne, le réseau peut « pendre » sans jamais répondre : on abandonne au bout de 12 s
  const ab = new AbortController(),
    to = setTimeout(() => ab.abort(), 12000);
  try {
    // les trois altitudes en une seule requête : Open-Meteo accepte des listes de coordonnées et renvoie un
    // tableau de prévisions, dans le même ordre
    const col = (/** @type {1 | 2 | 3} */ n) => POINTS_METEO.map(p => p[n]).join(',');
    const r = await fetch(
      `https://api.open-meteo.com/v1/forecast?latitude=${col(1)}&longitude=${col(2)}&elevation=${col(3)}&hourly=temperature_2m,wind_speed_10m,wind_gusts_10m,cloud_cover,visibility,freezing_level_height,snowfall,weather_code,wind_direction_10m,uv_index&timezone=Europe%2FParis&forecast_days=7&past_days=7`,
      { signal: ab.signal }
    );
    if (!r.ok) throw 0;
    const res = await r.json();
    if (!Array.isArray(res)) throw 0;
    const nw = { t: Date.now(), d: res.map(r => r && r.hourly) };
    if (!meteoValide(nw)) throw 0;
    METEO = nw;
    echecMeteo = '';
    ecrire('tvi3.wx', METEO);
  } catch (e) {
    echecMeteo = 'Le service météo ne répond pas : réessayez dans quelques minutes.';
    if (!navigator.onLine) echecMeteo = 'Pas de réseau : réessayez dès que le téléphone capte.';
    else if (ab.signal.aborted) echecMeteo = 'Réseau trop lent : réessayez dans un endroit qui capte mieux.';
    // sans météo gardée, l'explication est dans la carte ; sinon un message, et l'ancienne prévision reste affichée
    if (manual === true && METEO) avertir(echecMeteo + ' La dernière météo reste affichée.');
  } finally {
    clearTimeout(to);
    meteoEnCours = false;
  }
  texteBoutonMeteo('Actualiser');
  afficherMeteo();
}
// bouton « Actualiser » de la carte Météo (absent quand la carte n'est pas affichée)
/** @type {(t: string) => void} */
const texteBoutonMeteo = t => {
  const b = $('#wxR');
  if (b) b.textContent = t;
};
/** Rang de cette heure dans la prévision, ou -1. @type {(h: HeuresMeteo, day: string, hour: number) => number} */
const indexMeteo = (h, day, hour) => {
  if (!h._ix) {
    h._ix = new Map();
    h.time.forEach((t, i) => h._ix.set(t, i));
  }
  const i = h._ix.get(day + 'T' + String(hour).padStart(2, '0') + ':00');
  return i === undefined ? -1 : i;
};
/** Valeur au point i de POINTS_METEO, m minutes après minuit ; null si elle manque. @type {(i: number, v: ValeurMeteo, m: number, day?: string) => number | null} */
export function valeurMeteo(i, v, m, day) {
  if (!METEO) return null;
  const h = METEO.d[i];
  if (!h) return null;
  const k = indexMeteo(h, day || aujourdhui(), Math.floor(m / 60));
  const r = k < 0 ? null : h[v]?.[k]; // vent et UV : absents d'une prévision gardée par une ancienne version
  return typeof r === 'number' && isFinite(r) ? r : null;
}
// La météo s'affiche dans une seule carte de l'écran « Aujourd'hui » (carteMeteoJour, js/aujourdhui/cartes.js) : on la redessine.
export function afficherMeteo() {
  signaler('aujourdhui');
}
// Bande heure par heure à Bellevarde, isotherme et neige du jour : partie dépliable de la carte Météo
export function meteoHeuresHTML() {
  const fl = [...Array(24).keys()].map(hh => valeurMeteo(1, 'freezing_level_height', hh * 60)).filter(v => v !== null);
  let sn = 0;
  for (let hh = 0; hh < 24; hh++) {
    const v = valeurMeteo(1, 'snowfall', hh * 60);
    if (v) sn += v;
  }
  const hrs = [8, 9, 10, 11, 12, 13, 14, 15, 16, 17]
    .map(hh => {
      const T = valeurMeteo(1, 'temperature_2m', hh * 60),
        W = valeurMeteo(1, 'wind_gusts_10m', hh * 60),
        C = valeurMeteo(1, 'cloud_cover', hh * 60);
      return T === null
        ? ''
        : html`<div>
            <b>${hh} h</b>${Math.round(T)}°<br />${cielCourt(C)}<br />${W === null ? '—' : Math.round(W) + ' km/h'}
          </div>`;
    })
    .filter(Boolean);
  return html`<div class="hr">
      ${hrs.length ? hrs : brut('<p class="small">Pas de prévision pour aujourd\'hui.</p>')}
    </div>
    ${fl.length ? html`<p class="small">Isotherme 0 °C : ${Math.round(Math.min(...fl))} à ${Math.round(Math.max(...fl))} m · neige sur 24 h : ${sn.toFixed(0)} cm · rafales en km/h</p>` : ''}`;
}

export function alertesMeteo() {
  if (!METEO) return [];
  // neige déjà tombée depuis minuit, et neige à venir jusqu'à demain 8 h : seule celle-ci fait la poudreuse de demain
  let tombee = 0,
    aVenir = 0;
  const h0 = Math.floor(minutesMaintenant() / 60);
  for (let hh = 0; hh < 24; hh++) {
    const v = valeurMeteo(1, 'snowfall', hh * 60) || 0;
    if (hh < h0) tombee += v;
    else aVenir += v;
    if (hh < 8) aVenir += valeurMeteo(1, 'snowfall', hh * 60, demain()) || 0;
  }
  const gmax = Math.max(
      0,
      ...[9, 10, 11, 12, 13, 14, 15, 16].map(hh => valeurMeteo(2, 'wind_gusts_10m', hh * 60) || 0)
    ),
    vmin = Math.min(1e5, ...[9, 10, 11, 12, 13, 14, 15, 16].map(hh => valeurMeteo(1, 'visibility', hh * 60) ?? 1e5));
  const al = [];
  if (gmax >= 70)
    al.push(
      `Rafales jusqu'à ${Math.round(gmax)} km/h en altitude : les remontées exposées (Grande Motte, Pissaillas, Aiguille Percée) risquent de fermer.`
    );
  if (vmin < 1500)
    al.push('Visibilité faible : privilégiez les pistes en forêt (Forêt au Fornet, La Daille, Les Brévières).');
  if (aVenir >= 10)
    al.push(
      `Neige : ${Math.round(aVenir)} cm prévus d'ici demain matin à Bellevarde, poudreuse demain, prudence hors-piste.`
    );
  else if (tombee + aVenir >= 10)
    al.push(`Neige : ${Math.round(tombee + aVenir)} cm de fraîche à Bellevarde, prudence hors-piste.`);
  return al;
}
