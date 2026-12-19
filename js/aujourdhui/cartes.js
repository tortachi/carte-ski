/*
 * Écran « Aujourd'hui » : en-tête, météo, meilleures pistes, heure limite pour rentrer.
 */
import { NOM_COULEUR } from '../base/constantes.js';
import { brut, carteSvg, EN_LIGNE_HTTPS, enMinutes, heureTexte, html, squelette } from '../base/outils.js';
import { IDEES } from '../base/plan-officiel.js';
import { aujourdhui, DECALAGE_ESSAI, demain, FUSEAU, maintenant, minutesMaintenant } from '../base/temps.js';
import { appliquerVue, centrerSur, changerDecalY, decalY, unite } from '../carte/deplacement.js';
import { pistesIdee } from '../ecrans/idees.js';
import { faites, GRAND_ECRAN, REGLAGES, SEJOUR } from '../etat.js';
import {
  alertesMeteo,
  echecMeteo,
  libelleTemps,
  METEO,
  meteoEnCours,
  meteoHeuresHTML,
  POINTS_METEO,
  valeurMeteo
} from '../meteo/meteo.js';
import { conditionsHTML } from '../meteo/soleil-neige.js';
import { ligneFraicheur, meteoCouvre, meteoTropVieille } from '../resume/fraicheur.js';
import { meteoDemainHTML } from './demain.js';
/*
 * Écran « Aujourd'hui » (et mise en page grand écran) : en-tête, météo, où skier, retour à la maison,
 * idée du jour, rendez-vous à deux, demain, « Prêt à partir ? », installation, badge hors ligne.
 */
/* ================= Aujourd'hui + grand écran ================= */
export function centrerAuDessusFiche(x, y) {
  centrerSur(x, y);
  if (!GRAND_ECRAN.matches) {
    changerDecalY(decalY - carteSvg.clientHeight * 0.24 * unite());
    appliquerVue();
  }
}
export const carteJour = (t, b, id, fold) =>
  fold
    ? html`<details class="card tdsec" ${id ? html` id="${id}"` : ''}>
        <summary><h3>${t}</h3></summary>
        ${b}
      </details>`
    : html`<div class="card" ${id ? html` id="${id}"` : ''}>
        <h3>${t}</h3>
        ${b}
      </div>`;
export const ecartJours = (a, b) => Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 864e5);
export function enteteJour() {
  const t = aujourdhui();
  const lbl = new Date(maintenant()).toLocaleDateString('fr-FR', {
    timeZone: FUSEAU,
    weekday: 'long',
    day: 'numeric',
    month: 'long'
  });
  const before = ecartJours(t, SEJOUR.from),
    day = ecartJours(SEJOUR.from, t) + 1,
    len = ecartJours(SEJOUR.from, SEJOUR.to) + 1;
  let sub;
  if (before > 1)
    sub = `J-${before} avant le séjour. La veille du départ, ouvrez la carte une fois en wifi pour la dernière version.`;
  else if (before === 1) sub = 'Départ demain : ouvrez la carte en wifi ce soir pour tout mettre à jour.';
  else if (day <= len) sub = `Jour ${day} sur ${len} du séjour.`;
  else sub = 'Séjour terminé : le carnet reste dans « Séjour ».';
  return html`<h2 class="tdh">${lbl}</h2>
    <p class="lead">${sub}</p>`;
}
// Carte Météo unique : maintenant aux 3 altitudes, heure par heure (dépliable), demain ; le soir, demain d'abord
export function carteMeteoJour(fold) {
  if (!EN_LIGNE_HTTPS) return '';
  const btn = brut('<button class="mh36 btn ghost" id="wxR" data-tact="wx">Actualiser</button>');
  // mode essai : la météo du jour choisi n'existe pas encore, « Actualiser » n'y changerait rien
  if (DECALAGE_ESSAI && (!METEO || !meteoCouvre()))
    return carteJour(
      'Météo',
      html`<p class="small mt0">
        Mode essai : la météo du
        ${new Date(aujourdhui() + 'T12:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })} n'est pas
        encore connue. Pendant le séjour, elle s'affichera ici : maintenant aux trois altitudes, heure par heure et
        demain.
      </p>`,
      'tdWx',
      fold
    );
  if (!METEO)
    return carteJour(
      'Météo',
      meteoEnCours
        ? squelette('Chargement de la météo…', 4)
        : html`<div class="warn etat">
            <b>${echecMeteo ? "La météo n'a pas pu se charger" : 'Pas encore de météo'}</b>
            <p>
              ${echecMeteo || 'Elle se télécharge dès que le téléphone a du réseau, puis reste lisible hors ligne.'}
            </p>
            <button class="btn" id="wxR" data-tact="wx">Réessayer</button>
          </div>`,
      'tdWx',
      fold
    );
  const tom = meteoDemainHTML(),
    tomDay = new Date(demain() + 'T12:00').toLocaleDateString('fr-FR', { weekday: 'long' }),
    foot = html`${ligneFraicheur(METEO.t, 180, 'Prévision Open-Meteo')}${btn}`;
  if (!meteoCouvre())
    return carteJour(
      'Météo',
      html`${meteoTropVieille()}${
        tom
          ? html`<h4 class="sub">Demain · ${tomDay}</h4>
              ${tom}`
          : ''
      }${btn}`,
      'tdWx',
      fold
    );
  if (momentDeLaJournee() === 'eve' && tom)
    return carteJour(`Météo de demain · ${tomDay}`, html`${tom}${foot}`, 'tdWx', fold);
  const m = Math.min(Math.max(minutesMaintenant(), 480), 1080);
  const rows = POINTS_METEO.map((p, i) => {
    const T = valeurMeteo(i, 'temperature_2m', m),
      C = valeurMeteo(i, 'weather_code', m),
      G = valeurMeteo(i, 'wind_gusts_10m', m),
      V = valeurMeteo(i, 'visibility', m);
    const vis = V !== null && V < 10000 ? ' · visibilité ' + (V / 1000).toFixed(1).replace('.', ',') + ' km' : '';
    // une valeur manquante dans la prévision s'affiche « — » (et non « 0 km/h »)
    return html`<div class="tdwx">
      <span>${p[0]}</span><b>${T === null ? '—' : Math.round(T) + '°'}</b
      ><small
        >${T === null ? 'pas de données' : libelleTemps(C) + ' · rafales ' + (G === null ? '—' : Math.round(G) + ' km/h') + vis}</small
      >
    </div>`;
  });
  const al = alertesMeteo().map(a => html`<div class="warn">${a}</div>`);
  return carteJour(
    `Météo à ${heureTexte(m)}`,
    html`${rows}${al}${html`<details class="more" id="wxHoursD">
      <summary>Heure par heure à Bellevarde</summary>
      ${meteoHeuresHTML()}
    </details>`}${
      tom
        ? html`<h4 class="sub">Demain · ${tomDay}</h4>
            ${tom}`
        : ''
    }${foot}`,
    'tdWx',
    fold
  );
}
// Un bloc de la carte « Itinéraire » : sous-titre et contenu, sans repli
export const bloc = (t, b, id) =>
  html`<div class="itb" id="${id}">
    <h4 class="sub">${t}</h4>
    ${b}
  </div>`;
// Partie « Où skier » (contenu : conditionsHTML, js/meteo/soleil-neige.js)
export function carteMeilleuresPistes() {
  return bloc('Où skier', conditionsHTML(), 'tdBest');
}
export function ideeDuJour() {
  const ok = IDEES.filter(t => t.lvl === 'r' || REGLAGES.lvl >= 3);
  const windy = METEO && alertesMeteo().some(a => a.startsWith('Rafales'));
  let pool = windy ? ok.filter(t => !/Glacier|Iseran/.test(t.n)) : ok;
  if (!pool.length) pool = ok;
  return { t: pool[((ecartJours('2026-01-01', aujourdhui()) % pool.length) + pool.length) % pool.length], windy };
}
export const listePistesIdee = t =>
  html`<ul class="itp">
    ${pistesIdee(t).map(
      p =>
        html`<li>
          <span class="k-${p.c} dot"></span><b>${p.n}</b>
          <small>${NOM_COULEUR[p.c]} · ${p.dz} m D-</small> ${faites.has(p.id) ? '✓' : ''}
        </li>`
    )}
  </ul>`;
// Idée du jour (planning de la semaine, ou idée de journée de l'appli) : affichée dans « Ma journée » tant que rien n'est prévu
// idée déjà proposée en tête de « Ma journée » : on ne la répète pas dans « Autres idées de journée »
// modifiées depuis d'autres fichiers (un import ne peut pas être réaffecté)
// Ordre des cartes selon le moment de la journée (toutes repliées, l'utilisateur ouvre ce qu'il veut)
export function momentDeLaJournee(m = minutesMaintenant()) {
  const cl = enMinutes(REGLAGES.close) || 1020;
  if (m < 660) return 'am';
  if (m < 840) return 'day';
  return m <= cl + 10 ? 'pm' : 'eve';
}
// Pourquoi aucun trajet n'existe : l'heure, l'option « sans navette » ou le niveau (le premier qui débloque).
// Renvoie la fin d'une phrase : « <lieu> n'est pas accessible sans navette… »
