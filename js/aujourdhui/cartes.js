// @ts-check
/*
 * Écran « Aujourd'hui » : en-tête, météo, meilleures pistes, heure limite pour rentrer.
 */
import { brut, carteSvg, EN_LIGNE_HTTPS, enMinutes, heureTexte, html, squelette } from '../base/outils.js';
import { aujourdhui, DECALAGE_ESSAI, demain, FUSEAU, maintenant, minutesMaintenant } from '../base/temps.js';
import { centrerSur, deplacerEcran, unite } from '../carte/deplacement.js';
import { GRAND_ECRAN, REGLAGES, SEJOUR } from '../etat.js';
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
import { confortHTML } from '../meteo/confort.js';
import { ligneFraicheur, meteoCouvre, meteoTropVieille } from '../resume/fraicheur.js';
import { meteoDemainHTML } from './demain.js';
/*
 * Écran « Aujourd'hui » (et mise en page grand écran) : en-tête, météo, retour à la maison,
 * idée du jour, rendez-vous à deux, demain, « Prêt à partir ? », installation, badge hors ligne.
 */
/* ================= Aujourd'hui + grand écran ================= */
/** @type {(x: number, y: number) => void} */
export function centrerAuDessusFiche(x, y) {
  centrerSur(x, y);
  if (!GRAND_ECRAN.matches) {
    deplacerEcran(0, -carteSvg.clientHeight * 0.24 * unite());
  }
}
/** t : titre, b : contenu, fold : carte repliable. @type {(t: string, b: string, id?: string, fold?: boolean) => string} */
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
/** Jours de a à b (AAAA-MM-JJ), négatif si b est avant. @type {(a: string, b: string) => number} */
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
  if (SEJOUR.aSaisir)
    return html`<h2 class="tdh">${lbl}</h2>
      <p class="lead">
        Quand venez-vous ? Vos dates donnent le planning et le compte à rebours. Elles restent sur ce téléphone.
      </p>
      <button class="btn mb10" id="tdDates" data-tact="readyset">Choisir mes dates</button>`;
  let sub;
  if (before > 1)
    sub = html`<b class="tdj">J-${before}</b> avant le séjour. La veille du départ, ouvrez la carte une fois en wifi
      pour la dernière version.`;
  else if (before === 1) sub = 'Départ demain : ouvrez la carte en wifi ce soir pour tout mettre à jour.';
  else if (day <= len) sub = `Jour ${day} sur ${len} du séjour.`;
  else sub = 'Séjour terminé : le carnet reste dans « Séjour ».';
  return html`<h2 class="tdh">${lbl}</h2>
    <p class="lead">${sub}</p>`;
}
// Carte Météo unique : maintenant aux 3 altitudes, heure par heure (dépliable), demain ; le soir, demain d'abord
/** @type {(fold?: boolean) => string} */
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
    </details>`}${confortHTML(m)}${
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
/** @type {(t: string, b: string, id: string) => string} */
export const bloc = (t, b, id) =>
  html`<div class="itb" id="${id}">
    <h4 class="sub">${t}</h4>
    ${b}
  </div>`;
// Ordre des cartes selon le moment de la journée (toutes repliées, l'utilisateur ouvre ce qu'il veut)
export function momentDeLaJournee(m = minutesMaintenant()) {
  const cl = enMinutes(REGLAGES.close) || 1020;
  if (m < 660) return 'am';
  if (m < 840) return 'day';
  return m <= cl + 10 ? 'pm' : 'eve';
}
// Pourquoi aucun trajet n'existe : l'heure, l'option « sans navette » ou le niveau (le premier qui débloque).
// Renvoie la fin d'une phrase : « <lieu> n'est pas accessible sans navette… »
