/*
 * Écran « Aujourd'hui » : en-tête, météo, meilleures pistes, heure limite pour rentrer.
 */
import { NOM_COULEUR } from '../base/constantes.js';
import { ecouter } from '../base/evenements.js';
import {
  $,
  brut,
  carteSvg,
  dureeTexte,
  EN_LIGNE_HTTPS,
  enMinutes,
  GPS_DISPONIBLE,
  heureTexte,
  html,
  squelette
} from '../base/outils.js';
import { IDEES, VILLAGES } from '../base/plan-officiel.js';
import { aujourdhui, DECALAGE_ESSAI, demain, FUSEAU, maintenant, minutesMaintenant } from '../base/temps.js';
import { appliquerVue, centrerSur, changerDecalY, decalY, unite } from '../carte/deplacement.js';
import { pistesIdee } from '../ecrans/idees.js';
import { faites, GRAND_ECRAN, MA_POSITION, REGLAGES, SEJOUR } from '../etat.js';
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
import { positionFiable } from '../logique/gps.js';
import { ventDepasse } from '../logique/retour.js';
import { texteVent } from '../ouvertures/interface.js';
import { conditionsHTML } from '../meteo/soleil-neige.js';
import { ligneFraicheur, meteoCouvre, meteoTropVieille } from '../resume/fraicheur.js';
import { dernierDepart, noeudsDuLieu, reseauAbsent, reseauOuNul } from '../trajet/calcul.js';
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
// Un bloc de la carte « Gestion de l'itinéraire » : sous-titre et contenu, sans repli
const bloc = (t, b, id) =>
  html`<div class="itb" id="${id}">
    <h4 class="sub">${t}</h4>
    ${b}
  </div>`;
// Partie « Où skier » (contenu : conditionsHTML, js/meteo/soleil-neige.js)
export function carteMeilleuresPistes() {
  return bloc('Où skier', conditionsHTML(), 'tdBest');
}
// « Partir avant 16:05 » : même affichage depuis la position GPS ou depuis un point choisi
function heureLimiteHTML(D, gps) {
  if (D.free)
    return html`<div class="res">
      <div class="big">Retour à skis, sans remontée</div>
      <div class="small resn">
        Environ ${dureeTexte(D.skiT)} : pas d'heure limite (rentrez avant la fermeture des pistes).
      </div>
    </div>`;
  const left = D.ski !== null ? D.ski - minutesMaintenant() : null;
  const h = [];
  if (D.ski !== null)
    h.push(
      html`<div class="res ${left < 30 && left > -600 ? 'bg-r' : 'bg-head'}">
        <div class="big">Partir avant ${heureTexte(D.ski)}</div>
        <div class="small resn">
          ${gps ? 'Depuis votre position' : 'Depuis ce point'}, trajet ${dureeTexte(D.skiT)} au niveau
          ${['', 'bleu', 'rouge', 'noir'][REGLAGES.lvl]}, marge de 5 min
          comprise${left > 0 && left < 600 ? ' · il reste ' + dureeTexte(left * 60) : left <= 0 && left > -600 ? ' · liaison probablement ratée' : ''}.
        </div>
      </div>`
    );
  // vent fort prévu : deuxième heure limite, si les remontées exposées (liaisons) ferment avec le vent
  if (D.skiVent !== null && D.skiVent !== undefined)
    h.push(
      html`<div class="warn ouvw">
        💨 ${texteVent()} :
        ${ventDepasse(D.skiVent, minutesMaintenant()) ? 'partez dès que possible. Si les liaisons ferment, plus de retour à skis : train violet ou navette.' : html`si les liaisons ferment, partir avant <b>${heureTexte(D.skiVent)}</b>.`}
        ${D.busVent !== null && D.busVent !== undefined && D.busVent >= minutesMaintenant() ? html` Train violet au plus tard à ${heureTexte(D.busVent)}.` : ''}
      </div>`
    );
  if (D.bus !== null && (D.ski === null || D.bus > D.ski + 10))
    h.push(
      html`<div class="warn">
        ${D.ski === null ? 'Liaison à skis fermée' : 'Plan B si vous ratez la liaison'} : train violet gratuit, partir
        au plus tard à ${heureTexte(D.bus)}.
      </div>`
    );
  return html`${h}`;
}
export function carteHeureLimite() {
  const home = (VILLAGES.find(v => v[0] === REGLAGES.home) || VILLAGES[0])[1],
    m = minutesMaintenant(),
    last = m >= 840 && m <= enMinutes(REGLAGES.close) + 10;
  let from = '';
  if (!MA_POSITION) {
    const o = [...$('#rFrom').options].filter(x => x.value && !/^(gps|home|pick):$/.test(x.value));
    if (!o.some(x => x.value === departHeureLimite)) departHeureLimite = '';
    // pas de point imposé par défaut : sinon la carte affichait une erreur avant tout choix
    from = html`<label for="tdFrom">Depuis</label
      ><select id="tdFrom">
        <option value="">Choisir un point de départ…</option>
        ${o.map(x => html`<option value="${x.value}" ${x.value === departHeureLimite ? ' selected' : ''}>${x.textContent}</option>`)}</select
      >${GPS_DISPONIBLE ? brut('<button class="btn ghost mt8" data-tact="gps">Utiliser ma position</button>') : ''}`;
  }
  return bloc(
    html`Rentrer à la maison <small class="small" id="tdHomeSum"></small>`,
    html`<p class="small mt0">
        Vers <b>${home}</b> : liaisons jusqu'à ${REGLAGES.link}, autres remontées jusqu'à ${REGLAGES.close} au plus tard
        (réglables dans « Séjour »). Certaines ferment plus tôt : heure sur leur fiche, à vérifier sur place.
      </p>
      ${from}
      <div id="tdDead"><div id="tdDeadR">${MA_POSITION ? squelette('Calcul…', 2) : ''}</div></div>
      <button class="btn ghost w100 mt8" data-tact="homego">Itinéraire vers la maison</button>${
        last
          ? html`<h4 class="sub">Dernière descente idéale</h4>
              <div id="tdLast">
                ${MA_POSITION ? squelette('Calcul…', 2) : brut('<p class="small">La plus belle descente qui finit à la maison : elle se calcule depuis votre position GPS.</p>')}
              </div>`
          : ''
      }`,
    'tdHome'
  );
}
export let departHeureLimite = '';
document.addEventListener('change', e => {
  if (e.target && e.target.id === 'tdFrom') {
    departHeureLimite = e.target.value;
    heureLimiteMaison();
  }
});
export async function calculerHeureLimite() {
  if (!MA_POSITION) {
    heureLimiteMaison();
    return;
  }
  const o = $('#tdDeadR');
  if (!o) return;
  const f = $('#tdFrom');
  if (f) {
    f.previousElementSibling.remove();
    if (f.nextElementSibling && f.nextElementSibling.dataset.tact === 'gps') f.nextElementSibling.remove();
    f.remove();
  }
  const G = await reseauOuNul();
  if (!MA_POSITION || !$('#tdDeadR')) return;
  // avant : « Calcul… » restait affiché sans fin
  if (!G) {
    reseauAbsent($('#tdDeadR'), calculerHeureLimite);
    return;
  }
  const src = noeudsDuLieu(G, 'gps:', true),
    dst = noeudsDuLieu(G, 'home:');
  if (!positionFiable(MA_POSITION)) {
    resumeRetourMaison(null);
    o.innerHTML = brut(
      '<div class="warn">Position GPS trop imprécise pour calculer l’heure de retour : réessayez à découvert.</div>'
    );
    return;
  }
  if (!src.length) {
    o.innerHTML = brut('<div class="warn">Votre position est trop loin des pistes pour calculer le retour.</div>');
    return;
  }
  if (src.some(s => dst.includes(s))) {
    if ($('#tdHomeSum')) $('#tdHomeSum').textContent = '· vous y êtes';
    o.innerHTML = brut('<p>Vous êtes déjà à la maison.</p>');
    return;
  }
  const D = dernierDepart(G, src, dst, REGLAGES.lvl);
  resumeRetourMaison(D);
  if (!D) {
    o.innerHTML = brut('<div class="warn">Pas de trajet vers la maison à votre niveau depuis votre position.</div>');
    return;
  }
  o.innerHTML = heureLimiteHTML(D, true);
}
// L'essentiel du retour dans le titre de la carte « Rentrer à la maison », lisible même repliée
function resumeRetourMaison(D) {
  const el = $('#tdHomeSum');
  if (!el) return;
  if (!D) el.textContent = '';
  else if (D.free) el.textContent = '· à skis, sans remontée';
  else if (D.ski !== null)
    el.textContent = '· partir avant ' + heureTexte(D.ski) + (D.skiVent != null ? ' · 💨 vent' : '');
  else if (D.bus !== null) el.textContent = '· train violet avant ' + heureTexte(D.bus);
  else el.textContent = '· retour difficile';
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
async function heureLimiteMaison() {
  const out = $('#tdDeadR'),
    sel = $('#tdFrom');
  if (!out || !sel || MA_POSITION) return;
  const G = await reseauOuNul();
  if (!$('#tdDeadR')) return;
  if (!G) {
    if (sel.value) reseauAbsent($('#tdDeadR'), heureLimiteMaison);
    return;
  }
  const src = noeudsDuLieu(G, sel.value, true),
    dst = noeudsDuLieu(G, 'home:');
  if (!src.length) {
    out.innerHTML = '';
    return;
  }
  if (src.some(s => dst.includes(s))) {
    out.innerHTML = brut('<p class="small">Le départ choisi est déjà à la maison.</p>');
    return;
  }
  const D = dernierDepart(G, src, dst, REGLAGES.lvl);
  resumeRetourMaison(D);
  if (!D) {
    out.innerHTML = brut('<div class="warn">Pas de trajet vers la maison à ce niveau depuis ce point.</div>');
    return;
  }
  out.innerHTML = heureLimiteHTML(D, false); // affichage commun avec le calcul depuis la position GPS
}
ecouter('heure-limite', heureLimiteMaison);
export const changerDepartHeureLimite = v => (departHeureLimite = v); // pour les tests
