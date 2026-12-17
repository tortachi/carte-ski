/*
 * Écran « Aujourd'hui » : en-tête, météo, meilleures pistes, heure limite pour rentrer.
 */
import { CN } from '../base/constantes.js';
import { ecouter } from '../base/evenements.js';
import { $, dur, fmt, GEO, HOSTED, html, raw, svg, toMin } from '../base/outils.js';
import { IT, VILLAGES } from '../base/plan-officiel.js';
import { nowMin, nowT, SIM, todayStr, tomorrowStr, TZ } from '../base/temps.js';
import { apply, focusOn, setTy, ty, unit } from '../carte/deplacement.js';
import { itP } from '../ecrans/idees.js';
import { done, ME, ST, STAY, WIDE } from '../etat.js';
import { WMO, WX, wxAlerts, wxHoursHTML, WXP, wxVal } from '../meteo/meteo.js';
import { condHTML } from '../meteo/soleil-neige.js';
import { freshLine, wxCovers, wxTooOld } from '../resume/fraicheur.js';
import { graphOr, latestDep, placeNodes } from '../trajet/calcul.js';
import { wxTomorrowHTML } from './demain.js';
/*
 * Écran « Aujourd'hui » (et mise en page grand écran) : en-tête, météo, où skier, retour à la maison,
 * idée du jour, rendez-vous à deux, demain, « Prêt à partir ? », installation, badge hors ligne.
 */
/* ================= Aujourd'hui + grand écran ================= */
export function focusSheet(x, y) {
  focusOn(x, y);
  if (!WIDE.matches) {
    setTy(ty - svg.clientHeight * 0.24 * unit());
    apply();
  }
}
export const tdCard = (t, b, id, fold) =>
  fold
    ? html`<details class="card tdsec" ${id ? html` id="${id}"` : ''}>
        <summary><h3>${t}</h3></summary>
        ${b}
      </details>`
    : html`<div class="card" ${id ? html` id="${id}"` : ''}>
        <h3>${t}</h3>
        ${b}
      </div>`;
export const dDiff = (a, b) => Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 864e5);
export function tdHead() {
  const t = todayStr();
  const lbl = new Date(nowT()).toLocaleDateString('fr-FR', {
    timeZone: TZ,
    weekday: 'long',
    day: 'numeric',
    month: 'long'
  });
  const before = dDiff(t, STAY.from),
    day = dDiff(STAY.from, t) + 1,
    len = dDiff(STAY.from, STAY.to) + 1;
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
export function tdWx(fold) {
  if (!HOSTED) return '';
  const btn = raw('<button class="mh36 btn ghost" id="wxR" data-tact="wx">Actualiser</button>');
  // mode essai : la météo du jour choisi n'existe pas encore, « Actualiser » n'y changerait rien
  if (SIM && (!WX || !wxCovers()))
    return tdCard(
      'Météo',
      html`<p class="small mt0">
        Mode essai : la météo du
        ${new Date(todayStr() + 'T12:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })} n'est pas
        encore connue. Pendant le séjour, elle s'affichera ici : maintenant aux trois altitudes, heure par heure et
        demain.
      </p>`,
      'tdWx',
      fold
    );
  if (!WX)
    return tdCard(
      'Météo',
      html`<p class="small">Pas encore de météo : connectez-vous au réseau.</p>
        ${btn}`,
      'tdWx',
      fold
    );
  const tom = wxTomorrowHTML(),
    tomDay = new Date(tomorrowStr() + 'T12:00').toLocaleDateString('fr-FR', { weekday: 'long' }),
    foot = `${freshLine(WX.t, 180, 'Prévision Open-Meteo')}${btn}`;
  if (!wxCovers())
    return tdCard(
      'Météo',
      html`${wxTooOld()}${
        tom
          ? html`<h4 class="sub">Demain · ${tomDay}</h4>
              ${tom}`
          : ''
      }${btn}`,
      'tdWx',
      fold
    );
  if (tdSlot() === 'eve' && tom) return tdCard(`Météo de demain · ${tomDay}`, html`${tom}${foot}`, 'tdWx', fold);
  const m = Math.min(Math.max(nowMin(), 480), 1080);
  const rows = WXP.map((p, i) => {
    const T = wxVal(i, 'temperature_2m', m),
      C = wxVal(i, 'weather_code', m),
      G = wxVal(i, 'wind_gusts_10m', m),
      V = wxVal(i, 'visibility', m);
    const vis = V !== null && V < 10000 ? ' · visibilité ' + (V / 1000).toFixed(1).replace('.', ',') + ' km' : '';
    // une valeur manquante dans la prévision s'affiche « — » (et non « 0 km/h »)
    return html`<div class="tdwx">
      <span>${p[0]}</span><b>${T === null ? '—' : Math.round(T) + '°'}</b
      ><small
        >${T === null ? 'pas de données' : WMO(C) + ' · rafales ' + (G === null ? '—' : Math.round(G) + ' km/h') + vis}</small
      >
    </div>`;
  });
  const al = wxAlerts().map(a => html`<div class="warn">${a}</div>`);
  return tdCard(
    `Météo à ${fmt(m)}`,
    html`${rows}${al}${html`<details class="more" id="wxHoursD">
      <summary>Heure par heure à Bellevarde</summary>
      ${wxHoursHTML()}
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
// Carte « Où skier » unique (contenu : condHTML, js/meteo/soleil-neige.js)
export function tdBest(fold) {
  return tdCard('Où skier', condHTML(), 'tdBest', fold);
}
// « Partir avant 16:05 » : même affichage depuis la position GPS ou depuis un point choisi
export function deadHTML(D, gps) {
  if (D.free)
    return html`<div class="res">
      <div class="big">Retour à skis, sans remontée</div>
      <div class="small resn">Environ ${dur(D.skiT)} : pas d'heure limite (rentrez avant la fermeture des pistes).</div>
    </div>`;
  const left = D.ski !== null ? D.ski - nowMin() : null;
  const h = [];
  if (D.ski !== null)
    h.push(
      html`<div class="res ${left < 30 && left > -600 ? 'bg-r' : 'bg-head'}">
        <div class="big">Partir avant ${fmt(D.ski)}</div>
        <div class="small resn">
          ${gps ? 'Depuis votre position' : 'Depuis ce point'}, trajet ${dur(D.skiT)} au niveau
          ${['', 'bleu', 'rouge', 'noir'][ST.lvl]}, marge de 5 min
          comprise${left > 0 && left < 600 ? ' · il reste ' + dur(left * 60) : left <= 0 && left > -600 ? ' · liaison probablement ratée' : ''}.
        </div>
      </div>`
    );
  if (D.bus !== null && (D.ski === null || D.bus > D.ski + 10))
    h.push(
      html`<div class="warn">
        ${D.ski === null ? 'Liaison à skis fermée' : 'Plan B si vous ratez la liaison'} : train violet gratuit, partir
        au plus tard à ${fmt(D.bus)}.
      </div>`
    );
  return html`${h}`;
}
export function tdDead(fold) {
  const home = (VILLAGES.find(v => v[0] === ST.home) || VILLAGES[0])[1],
    m = nowMin(),
    last = m >= 840 && m <= toMin(ST.close) + 10;
  let from = '';
  if (!ME) {
    const o = [...$('#rFrom').options].filter(x => x.value && !/^(gps|home|pick):$/.test(x.value));
    if (!o.some(x => x.value === tdFromV)) tdFromV = '';
    // pas de point imposé par défaut : sinon la carte affichait une erreur avant tout choix
    from = html`<label for="tdFrom">Depuis</label
      ><select id="tdFrom">
        <option value="">Choisir un point de départ…</option>
        ${o.map(x => html`<option value="${x.value}" ${x.value === tdFromV ? ' selected' : ''}>${x.textContent}</option>`)}</select
      >${GEO ? raw('<button class="btn ghost mt8" data-tact="gps">Utiliser ma position</button>') : ''}`;
  }
  return tdCard(
    html`Rentrer à la maison <small class="small" id="tdHomeSum"></small>`,
    html`<p class="small mt0">
        Vers <b>${home}</b> : dernières liaisons vers ${ST.link}, autres remontées vers ${ST.close} (à vérifier sur
        place, réglables dans « Séjour »).
      </p>
      ${from}
      <div id="tdDead"><div id="tdDeadR">${ME ? raw('<p class="small">Calcul…</p>') : ''}</div></div>
      <button class="btn ghost w100 mt8" data-tact="homego">Itinéraire vers la maison</button>${
        last
          ? html`<h4 class="sub">Dernière descente idéale</h4>
              <div id="tdLast">
                ${ME ? raw('<p class="small">Calcul…</p>') : raw('<p class="small">La plus belle descente qui finit à la maison : elle se calcule depuis votre position GPS.</p>')}
              </div>`
          : ''
      }`,
    'tdHome',
    fold
  );
}
export let tdFromV = '';
document.addEventListener('change', e => {
  if (e.target && e.target.id === 'tdFrom') {
    tdFromV = e.target.value;
    homeDeadline();
  }
});
export async function tdDeadCalc() {
  if (!ME) {
    homeDeadline();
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
  const G = await graphOr();
  if (!G || !ME || !$('#tdDeadR')) return;
  const src = placeNodes(G, 'gps:'),
    dst = placeNodes(G, 'home:');
  if (!src.length) return;
  if (src.some(s => dst.includes(s))) {
    if ($('#tdHomeSum')) $('#tdHomeSum').textContent = '· vous y êtes';
    o.innerHTML = raw('<p>Vous êtes déjà à la maison.</p>');
    return;
  }
  const D = latestDep(G, src, dst, ST.lvl);
  homeSum(D);
  if (!D) {
    o.innerHTML = raw('<div class="warn">Pas de trajet vers la maison à votre niveau depuis votre position.</div>');
    return;
  }
  o.innerHTML = deadHTML(D, true);
}
// L'essentiel du retour dans le titre de la carte « Rentrer à la maison », lisible même repliée
export function homeSum(D) {
  const el = $('#tdHomeSum');
  if (!el) return;
  if (!D) el.textContent = '';
  else if (D.free) el.textContent = '· à skis, sans remontée';
  else if (D.ski !== null) el.textContent = '· partir avant ' + fmt(D.ski);
  else if (D.bus !== null) el.textContent = '· train violet avant ' + fmt(D.bus);
  else el.textContent = '· retour difficile';
}
export function tdIdeaPick() {
  const ok = IT.filter(t => t.lvl === 'r' || ST.lvl >= 3);
  const windy = WX && wxAlerts().some(a => a.startsWith('Rafales'));
  let pool = windy ? ok.filter(t => !/Glacier|Iseran/.test(t.n)) : ok;
  if (!pool.length) pool = ok;
  return { t: pool[((dDiff('2026-01-01', todayStr()) % pool.length) + pool.length) % pool.length], windy };
}
export const itUl = t =>
  html`<ul class="itp">
    ${itP(t).map(
      p =>
        html`<li>
          <span class="k-${p.c} dot"></span><b>${p.n}</b>
          <small>${CN[p.c]} · ${p.dz} m D-</small> ${done.has(p.id) ? '✓' : ''}
        </li>`
    )}
  </ul>`;
// Idée du jour (planning de la semaine, ou idée de journée de l'appli) : affichée dans « Ma journée » tant que rien n'est prévu
// idée déjà proposée en tête de « Ma journée » : on ne la répète pas dans « Autres idées de journée »
// modifiées depuis d'autres fichiers (un import ne peut pas être réaffecté)
export const setTdFromV = v => (tdFromV = v); // pour les tests
// Ordre des cartes selon le moment de la journée (toutes repliées, l'utilisateur ouvre ce qu'il veut)
export function tdSlot(m = nowMin()) {
  const cl = toMin(ST.close) || 1020;
  if (m < 660) return 'am';
  if (m < 840) return 'day';
  return m <= cl + 10 ? 'pm' : 'eve';
}
// Pourquoi aucun trajet n'existe : l'heure, l'option « sans navette » ou le niveau (le premier qui débloque).
// Renvoie la fin d'une phrase : « <lieu> n'est pas accessible sans navette… »
export async function homeDeadline() {
  const out = $('#tdDeadR'),
    sel = $('#tdFrom');
  if (!out || !sel || ME) return;
  const G = await graphOr();
  if (!G || !$('#tdDeadR')) return;
  const src = placeNodes(G, sel.value),
    dst = placeNodes(G, 'home:');
  if (!src.length) {
    out.innerHTML = '';
    return;
  }
  if (src.some(s => dst.includes(s))) {
    out.innerHTML = raw('<p class="small">Le départ choisi est déjà à la maison.</p>');
    return;
  }
  const D = latestDep(G, src, dst, ST.lvl);
  homeSum(D);
  if (!D) {
    out.innerHTML = raw('<div class="warn">Pas de trajet vers la maison à ce niveau depuis ce point.</div>');
    return;
  }
  out.innerHTML = deadHTML(D, false); // affichage commun avec le calcul depuis la position GPS
}
ecouter('heure-limite', homeDeadline);
