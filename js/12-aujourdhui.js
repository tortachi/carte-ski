/*
 * Écran « Aujourd'hui » (et mise en page grand écran) : en-tête, météo, où skier, retour à la maison,
 * idée du jour, rendez-vous à deux, demain, « Prêt à partir ? », installation, badge hors ligne.
 */
import {
  $,
  addDays,
  cut,
  dur,
  fmt,
  GEO,
  HOSTED,
  html,
  IOS,
  isDay,
  isHM,
  load,
  logErr,
  nowMin,
  nowT,
  raw,
  save,
  showIn,
  SIM,
  svg,
  toast,
  toMin,
  TZ
} from './01-outils.js';
import { CN, PRJ, depDefault } from './02-constantes.js';
import { IT, VILLAGES } from './03-plan-officiel.js';
import { DAY, DONEAT, ME, PANEL, PI, ST, STAY, WIDE, byId, done, fav, mine } from './04-etat.js';
import {
  apply,
  centerOf,
  closeSheet,
  findItem,
  focusOn,
  offState,
  openSheet,
  renderOff,
  setTy,
  ty,
  unit
} from './05-carte.js';
import {
  dijkstra,
  extraOpt,
  fillPlaces,
  findMy,
  graphOr,
  homeDeadline,
  latestDep,
  placeNodes,
  routeNow,
  setDep,
  setPlaceFromItem
} from './06-trajet.js';
import { itMode, itP, renderIt } from './07-vues.js';
import {
  WMO,
  WX,
  WXP,
  condHTML,
  ctMin,
  fetchWx,
  optimizeDay,
  renderDay,
  setCT_M,
  sunOn,
  todayStr,
  unPRJ,
  wxAlerts,
  wxHoursHTML,
  wxVal
} from './09-meteo-soleil.js';
import { GEO_HELP, gpsStart, shareXY, shForget, trkDays, watchId } from './10-gps.js';
import { go } from './11-carnet.js';
import { freshLine, wxCovers, wxTooOld } from './13-resume.js';
import { backGuard, bkExport, initSim, tdBackup } from './14-donnees.js';
import { onEtat } from './16-etat-pistes.js';
import {
  applyGlove,
  lastShow,
  makePlan,
  nearCat,
  nearGo,
  planDay,
  renderNear,
  secWhy,
  setNearCat,
  stayDays,
  tdLastCalc
} from './15-outils-ski.js';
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
const dDiff = (a, b) => Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 864e5);
function tdHead() {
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
  const sub =
    before > 1
      ? `J-${before} avant le séjour. La veille du départ, ouvrez la carte une fois en wifi pour la dernière version.`
      : before === 1
        ? 'Départ demain : ouvrez la carte en wifi ce soir pour tout mettre à jour.'
        : day <= len
          ? `Jour ${day} sur ${len} du séjour.`
          : 'Séjour terminé : le carnet reste dans « Séjour ».';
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
// Carte « Où skier » unique (contenu : condHTML, js/09-meteo-soleil.js)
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
function tdDead(fold) {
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
async function tdDeadCalc() {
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
  el.textContent = !D
    ? ''
    : D.free
      ? '· à skis, sans remontée'
      : D.ski !== null
        ? '· partir avant ' + fmt(D.ski)
        : D.bus !== null
          ? '· train violet avant ' + fmt(D.bus)
          : '· retour difficile';
}
function tdIdeaPick() {
  const ok = IT.filter(t => t.lvl === 'r' || ST.lvl >= 3);
  const windy = WX && wxAlerts().some(a => a.startsWith('Rafales'));
  let pool = windy ? ok.filter(t => !/Glacier|Iseran/.test(t.n)) : ok;
  if (!pool.length) pool = ok;
  return { t: pool[((dDiff('2026-01-01', todayStr()) % pool.length) + pool.length) % pool.length], windy };
}
const itUl = t =>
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
export let TD_IT = null;
function tdIdea() {
  TD_IT = null;
  const d = todayStr(),
    P = stayDays().includes(d) && makePlan()[d],
    week = raw('<button class="lnk plnk" data-tact="plansee">Planning de la semaine ›</button>');
  if (P) {
    const t = P.S.it && IT.find(x => x.id === P.S.it),
      ok = t && ST.lvl >= 2 && (t.lvl === 'r' || ST.lvl >= 3),
      // « Le grand tour Val ↔ Tignes » sous « Grand tour Val ↔ Tignes » : même nom, on ne le répète pas
      nm = x =>
        x
          .toLowerCase()
          .replace(/^(le|la|les|l') ?/, '')
          .trim(),
      same = ok && nm(t.n) === nm(P.S.n);
    if (ok) TD_IT = t.id;
    return html`<p class="small m0">${P.manual ? 'Secteur choisi dans le planning :' : "Proposition de l'appli :"}</p>
      <p class="pick">${P.S.n}</p>
      <p class="small mt0">${P.manual ? '' : secWhy(P.S, P.w)}</p>
      ${ok ? html`${same ? '' : html`<p class="m600 small">Idée : ${t.n}</p>`}${itUl(t)}` : ''}
      <div class="row">
        <button class="btn acc" data-tact="planday" data-id="${P.S.id}">
          ${ok ? 'Calculer cette journée' : 'Préparer la journée'}
        </button>
      </div>
      ${week}`;
  }
  if (ST.lvl < 2)
    return html`<p class="small mt0">L'appli peut choisir des pistes de votre niveau selon le soleil et la neige.</p>
      <div class="row"><button class="btn acc" data-tact="sugg">Me proposer une journée</button></div>`;
  const { t, windy } = tdIdeaPick();
  TD_IT = t.id;
  return html`<p class="small m0">Proposition de l'appli :</p>
    <p class="pick">${t.n}</p>
    <p class="small mt0">${t.d}${windy ? " Choisie à l'abri du vent." : ''}</p>
    ${itUl(t)}
    <div class="row"><button class="btn acc" data-act="it" data-id="${t.id}">Calculer cette journée</button></div>`;
}
function tdResume() {
  const t = todayStr(),
    last = dDiff(STAY.to, t);
  if (last < 0 || (last === 0 && nowMin() < 900)) return '';
  if (!Object.keys(DONEAT).length && !trkDays().length) return '';
  return tdCard(
    last === 0 ? 'Dernier jour : votre résumé' : 'Votre résumé du séjour',
    raw(
      '<p>Une image avec la carte de vos traces, le dénivelé de chaque jour, vos records et vos défis, prête à envoyer.</p><button class="btn acc w100" data-tact="resume">Créer l\'image du séjour</button>'
    )
  );
}
// « Ma journée » (planificateur fixe de l'onglet) : l'idée du jour tant que rien n'est prévu, et son résumé dans le titre
function tdMine() {
  const box = $('#tdIdeaBox');
  if (!box) return;
  const L = DAY.list.map(id => byId[id]).filter(Boolean),
    fm = findMy();
  if (L.length) TD_IT = null;
  box.innerHTML = L.length ? '' : html`${tdIdea()}${fm ? html`<div class="row">${fm}</div>` : ''}`;
  $('#tdDaySum').textContent = L.length
    ? `· ${L.length} piste${L.length > 1 ? 's' : ''}${L.every(p => done.has(p.id)) ? ' ✓' : ''}`
    : '· rien de prévu';
}
// Météo en une ligne en haut de l'onglet ; toucher ouvre la carte Météo complète
function tdWxLine() {
  if (!HOSTED || SIM || !WX || !wxCovers()) return '';
  const m = Math.min(Math.max(nowMin(), 480), 1080),
    T = wxVal(1, 'temperature_2m', m),
    C = wxVal(1, 'weather_code', m);
  if (T === null) return '';
  const al = wxAlerts();
  return html`<button class="tdwxl" data-tact="wxgo">
    <span
      >${WMO(C)} · <b>${Math.round(T)}°</b> à
      Bellevarde${al.length ? html` · <span class="tdwxa">⚠ ${al[0].split(/[ :]/)[0]}</span>` : ''}</span
    ><span aria-hidden="true">›</span>
  </button>`;
}
// Ordre des cartes selon le moment de la journée (toutes repliées, l'utilisateur ouvre ce qu'il veut)
export function tdSlot(m = nowMin()) {
  const cl = toMin(ST.close) || 1020;
  return m < 660 ? 'am' : m < 840 ? 'day' : m <= cl + 10 ? 'pm' : 'eve';
}
// Trois cartes, chacune une seule fois : Où skier, Météo (avec demain), Rentrer à la maison
const TD_ORDER = {
  am: [['best'], ['home', 'wx']],
  day: [['best'], ['home', 'wx']],
  pm: [['home', 'best'], ['wx']],
  eve: [['wx'], ['best', 'home']]
};
let tdFirst = true;
export function renderToday() {
  const F = { wx: tdWx, best: tdBest, home: tdDead };
  const slot = tdSlot(),
    [op, fo] = TD_ORDER[slot];
  // les parties que l'utilisateur a dépliées restent dépliées quand l'écran se redessine
  const openIds = [...document.querySelectorAll('#tdTop details[open][id], #tdOut details[open][id]')].map(d => d.id);
  $('#tdTop').innerHTML = html`${tdHead()}${tdWxLine()}${tdReady()}${tdRdv()}${tdInstall()}${tdBackup()}${tdResume()}`;
  $('#tdOut').innerHTML =
    // toutes repliables comme « Aller à… » et « Ma journée » ; l'ordre suit le moment de la journée
    html`${[...op, ...fo].map(k => F[k](true))}`;
  openIds.forEach(id => {
    const d = document.getElementById(id);
    if (d) d.open = true;
  });
  tdMine();
  if (tdFirst) {
    tdFirst = false;
    // À l'ouverture, la carte utile à ce moment est dépliée (les autres restent à un toucher) :
    // hors séjour, rien (« Prêt à partir ? » et le planning suffisent) ; l'après-midi, le retour à la maison ;
    // le soir, la météo de demain ; sinon la journée prévue, ou à défaut « Aller à… ».
    const t = todayStr(),
      out = t < STAY.from || t > STAY.to,
      first = out ? null : slot === 'pm' ? 'tdHome' : slot === 'eve' ? 'tdWx' : DAY.list.length ? 'tdDay' : 'tdGo';
    $('#tdGo').open = first === 'tdGo';
    if (first && first !== 'tdGo' && $('#' + first)) $('#' + first).open = true;
    if (first === 'tdDay') {
      renderDay();
      renderIt();
    }
  }
  tdDeadCalc();
  rdvCalc();
  tdLastCalc();
  tdReadyCalc();
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-tact]');
  if (!b) return;
  e.preventDefault();
  const a = b.dataset.tact;
  if (a === 'rdv') {
    rdvOpen(b.dataset.id);
    return;
  }
  if (a.startsWith('rdv')) {
    rdvAct(a);
    return;
  }
  if (a === 'neargo') {
    nearGo(b.dataset.id);
    return;
  }
  if (a === 'lastshow') {
    lastShow();
    return;
  }
  if (a === 'planday') {
    planDay(b.dataset.id);
    return;
  }
  if (a === 'plansee') {
    go('vMe');
    setTimeout(() => {
      const g = $('#sPlan');
      if (g) showIn(g);
    }, 60);
    return;
  }
  if (a === 'bk') {
    bkExport();
    return;
  }
  if (a === 'readyoff') {
    go('vMap');
    $('#lay').classList.add('on');
    renderOff().then(() => showIn($('#layOff')));
    return;
  }
  if (a === 'readygps') {
    readyGps(b);
    return;
  }
  if (a === 'readyset') {
    go('vMe');
    setTimeout(() => showIn($('#sReg')), 60);
    return;
  }
  if (a === 'instok') {
    save('tvi3.instOk', true);
    renderToday();
    return;
  }
  if (a === 'wx') fetchWx(true);
  else if (a === 'ctnow') {
    setCT_M(null);
    renderToday();
  } else if (a === 'sos') go('vSos');
  else if (a === 'sun') {
    go('vMap');
    sunOn(ctMin());
  } else if (a === 'wxgo') {
    const w = $('#tdWx');
    if (w) {
      if (w.tagName === 'DETAILS') w.open = true;
      showIn(w);
    }
  } else if (a === 'homego') {
    fillPlaces();
    $('#rFrom').value = ME ? 'gps:' : tdFromV || $('#rFrom').value;
    $('#rTo').value = 'home:';
    // sans GPS ni point choisi, le départ serait déjà la maison : on demande d'où l'on part
    if ($('#rFrom').value === 'home:') {
      itMode('A');
      $('#rOut').innerHTML = raw(
        '<div class="warn">D\'où partez-vous ? Choisissez le départ ci-dessus (ou « Choisir sur la carte… »), puis « Calculer ».</div>'
      );
      $('#rFrom').focus();
      return;
    }
    setDep(depDefault());
    itMode('A');
    routeNow();
  } else if (a === 'day') {
    go('vToday');
    itMode('J');
    if (DAY.list.length) optimizeDay();
  } else if (a === 'sugg') {
    go('vToday');
    itMode('J');
    $('#dSugg').click();
    optimizeDay();
  } else if (a === 'gps') {
    if (watchId === null) gpsStart();
    b.disabled = true;
    b.textContent = 'Recherche de votre position…';
    let n = 0;
    const iv = setInterval(() => {
      if (ME || ++n > 30) {
        clearInterval(iv);
        if (ME) {
          tdDeadCalc();
          rdvCalc();
          tdLastCalc();
        } else {
          b.disabled = false;
          b.textContent = 'Position introuvable, réessayer';
        }
      }
    }, 1000);
  }
});
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape') return;
  const d = document.querySelector('.dlg.on');
  if (d) {
    d.classList.remove('on');
    return;
  }
  if ($('#lay').classList.contains('on')) {
    $('#lay').classList.remove('on');
    return;
  }
  if ($('#sheet').classList.contains('on')) closeSheet();
});
export function initToday() {
  if (initSim()) return;
  applyGlove();
  $('#nearTabs').onclick = e => {
    const b = e.target.closest('button[data-c]');
    if (!b) return;
    setNearCat(nearCat === b.dataset.c ? null : b.dataset.c);
    renderNear();
  };
  graphOr().then(G => {
    if (G && $('#vToday').classList.contains('on')) renderToday();
  });
  WIDE.addEventListener('change', () => go(WIDE.matches ? 'vMap' : PANEL));
  const t = todayStr(),
    first = load('tvi3.todaySeen', '') !== t;
  save('tvi3.todaySeen', t);
  netBadge();
  if (rdvIn) rdvAsk();
  else if (RDV_IN && rdvLive()) toast(`Rendez-vous reçu : ${RDV.n}, ${dayLbl(RDV.d)} à ${RDV.t}`);
  if (WIDE.matches) go('vMap');
  else if (first || RDV_IN) go('vToday');
  backGuard();
  // nouvel état des pistes reçu : les heures limites et la dernière descente en tiennent compte
  onEtat(() => {
    if ($('#vToday').classList.contains('on') && PI.length) renderToday();
  });
  // demande à iOS de ne jamais effacer les données de l'appli (pistes, points, traces)
  try {
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist();
  } catch (e) {}
}

/* ================= Rendez-vous à deux ================= */
const rdvOK = r =>
  !!r &&
  typeof r.id === 'string' &&
  isFinite(r.x) &&
  isFinite(r.y) &&
  isHM(r.t) &&
  isDay(r.d) &&
  typeof r.n === 'string';
let RDV = load('tvi3.rdv', null),
  rdvPend = null;
if (!rdvOK(RDV)) RDV = null;
export const tomorrowStr = () => addDays(todayStr(), 1);
const rdvLive = () => RDV && (RDV.d > todayStr() || (RDV.d === todayStr() && toMin(RDV.t) + 60 > nowMin()));
const dayLbl = d =>
  d === todayStr()
    ? "aujourd'hui"
    : d === tomorrowStr()
      ? 'demain'
      : new Date(d + 'T12:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
function rdvOpen(id) {
  const it = id === 'me' ? ME && { n: 'Ma position', x: ME.x, y: ME.y } : findItem(id);
  if (!it) return;
  const [x, y] = id === 'me' ? [it.x, it.y] : centerOf(it);
  rdvPend = { id: id === 'me' ? 'sh' + Math.round(x) + '_' + Math.round(y) : id, x, y };
  $('#rdvOn').checked = false;
  rdvWhenUI();
  const m = nowMin();
  const t = m < 600 ? 750 : Math.min(Math.ceil((m + 40) / 15) * 15, 1020);
  $('#rdvName').value = cut(it.n || 'Point de rendez-vous', 40);
  $('#rdvT').value = fmt(t);
  $('#rdvD').value = todayStr();
  $('#dlgRdv').classList.add('on');
}
function rdvWhenUI() {
  const on = $('#rdvOn').checked;
  $('#rdvWhen').hidden = !on;
  $('#rdvGo').textContent = on ? 'Enregistrer et envoyer' : 'Envoyer le lieu';
}
$('#rdvOn').onchange = () => {
  rdvWhenUI();
  if ($('#rdvOn').checked) $('#rdvT').focus();
};
function rdvLink(r) {
  const [lo, la] = unPRJ(r.x, r.y);
  return `${location.origin}${location.pathname}?pt=${la.toFixed(5)},${lo.toFixed(5)}&n=${encodeURIComponent(r.n)}&rdv=${r.t}&d=${r.d}`;
}
async function rdvShare(r) {
  const text = `Rendez-vous ${dayLbl(r.d)} à ${r.t.replace(':', 'h')} : ${r.n}`,
    url = rdvLink(r);
  try {
    if (navigator.share) {
      await navigator.share({ title: 'Rendez-vous ski', text, url });
      return;
    }
  } catch (e) {
    if (e.name === 'AbortError') return;
  }
  try {
    await navigator.clipboard.writeText(text + '\n' + url);
    toast('Lien du rendez-vous copié');
  } catch (e) {
    toast(text);
  }
}
$('#fRdv').addEventListener('submit', e => {
  e.preventDefault();
  if (!rdvPend) return;
  if (!$('#rdvOn').checked) {
    const n = $('#rdvName').value.trim() || 'Point';
    $('#dlgRdv').classList.remove('on');
    shareXY(n, rdvPend.x, rdvPend.y);
    return;
  }
  const t = $('#rdvT').value,
    d = isDay($('#rdvD').value) ? $('#rdvD').value : todayStr();
  if (!isHM(t)) {
    toast('Choisissez une heure');
    return;
  }
  RDV = { id: rdvPend.id, n: $('#rdvName').value.trim() || 'Rendez-vous', x: rdvPend.x, y: rdvPend.y, t, d };
  save('tvi3.rdv', RDV);
  $('#dlgRdv').classList.remove('on');
  closeSheet();
  toast(`Rendez-vous ${dayLbl(d)} à ${t}`);
  rdvShare(RDV);
  if ($('#vToday').classList.contains('on')) renderToday();
});
$('#rdvCancel').onclick = () => $('#dlgRdv').classList.remove('on');
export function rdvRead() {
  try {
    const q = new URLSearchParams(location.search);
    const pt = q.get('pt'),
      t = q.get('rdv'),
      d = q.get('d');
    if (!pt || !isHM(t) || !isDay(d)) return;
    const [la, lo] = pt.split(',').map(Number);
    if (!isFinite(la) || !isFinite(lo)) return;
    const [x, y] = PRJ(lo, la);
    if (x < -3000 || x > 5000 || y < -3000 || y > 5000) return;
    const r = {
      id: 'sh' + Math.round(la * 1e5) + '_' + Math.round(lo * 1e5),
      n: cut(q.get('n') || 'Rendez-vous', 40),
      x,
      y,
      t,
      d
    };
    RDV_IN = true;
    // un rendez-vous à venir, différent, existe déjà : on demande avant de l'écraser (voir rdvAsk)
    if (rdvLive() && !(RDV.id === r.id && RDV.t === r.t && RDV.d === r.d)) {
      rdvIn = r;
      return;
    }
    RDV = r;
    save('tvi3.rdv', RDV);
  } catch (e) {
    logErr('Lien de rendez-vous illisible : ' + e.message, 'rdvRead');
  }
}
export let RDV_IN = false,
  rdvIn = null; // rendez-vous reçu par lien, en attente de confirmation
function rdvAsk() {
  if (!rdvIn) return;
  $('#rdvInTxt').textContent =
    `Vous avez déjà rendez-vous ${dayLbl(RDV.d)} à ${RDV.t} : ${RDV.n}. Le lien reçu propose ${dayLbl(rdvIn.d)} à ${rdvIn.t} : ${rdvIn.n}.`;
  $('#dlgRdvIn').classList.add('on');
}
$('#rdvInYes').onclick = () => {
  if (rdvIn) {
    RDV = rdvIn;
    save('tvi3.rdv', RDV);
    toast(`Rendez-vous remplacé : ${RDV.n}, ${dayLbl(RDV.d)} à ${RDV.t}`);
  }
  rdvIn = null;
  $('#dlgRdvIn').classList.remove('on');
  if ($('#vToday').classList.contains('on')) renderToday();
};
$('#rdvInNo').onclick = () => {
  shForget(rdvIn && rdvIn.id); // le lieu du rendez-vous refusé ne reste pas dans « Mes points »
  rdvIn = null;
  $('#dlgRdvIn').classList.remove('on');
  toast('Rendez-vous actuel gardé');
};
async function rdvCalc() {
  const o = $('#tdRdv');
  if (!o || !rdvLive() || RDV.d !== todayStr()) return;
  const T = toMin(RDV.t);
  if (!ME) {
    o.innerHTML = GEO ? raw('<button class="btn ghost" data-tact="gps">Quand partir ? (ma position)</button>') : '';
    return;
  }
  const G = await graphOr();
  if (!G || !ME || !RDV) return;
  const src = placeNodes(G, 'gps:'),
    dst = placeNodes(G, 'xy:' + RDV.x + ',' + RDV.y);
  if (!src.length || !dst.length) return;
  if (src.some(s => dst.includes(s)) || Math.hypot(ME.x - RDV.x, ME.y - RDV.y) < 15) {
    o.innerHTML = raw('<p><b>Vous y êtes.</b></p>');
    return;
  }
  const ok = m => {
    const R = dijkstra(G, src, dst, m, ST.lvl);
    return R && m + R.t / 60 <= T;
  };
  const now = nowMin();
  if (!ok(now)) {
    const R = dijkstra(G, src, dst, now, ST.lvl);
    o.innerHTML = html`<div class="warn">
      ${R ? html`En partant maintenant, arrivée vers ${fmt(now + R.t / 60)} : prévenez l'autre.` : 'Pas de trajet à votre niveau depuis votre position.'}
    </div>`;
    return;
  }
  let lo = now,
    hi = T;
  while (hi - lo > 2) {
    const m = (lo + hi) >> 1;
    ok(m) ? (lo = m) : (hi = m);
  }
  const R = dijkstra(G, src, dst, lo, ST.lvl),
    left = lo - 5 - now;
  o.innerHTML = html`<div class="res ${left < 10 ? 'bg-r' : 'bg-head'}">
    <div class="big">${left <= 0 ? 'Partez maintenant' : 'Partir avant ' + fmt(lo - 5)}</div>
    <div class="small resn">
      Trajet ${dur(R.t)} depuis votre position, marge de 5 min
      comprise${left > 0 ? ' · il reste ' + dur(left * 60) : ''}.
    </div>
  </div>`;
}
function tdRdv() {
  if (!rdvLive()) return '';
  const today = RDV.d === todayStr(),
    left = toMin(RDV.t) - nowMin();
  return html`<div class="card rdvc">
    <h3>Rendez-vous ${dayLbl(RDV.d)} à ${RDV.t}</h3>
    <p class="rdvn">${RDV.n}</p>
    ${today && left > 0 ? html`<p class="small mt0">dans ${dur(left * 60)}</p>` : ''}
    <div id="tdRdv"></div>
    <div class="row mt8">
      <button class="btn acc" data-tact="rdvgo">Itinéraire</button
      ><button class="btn ghost" data-tact="rdvmap">Sur la carte</button
      ><button class="btn ghost" data-tact="rdvsh">Renvoyer</button>${findMy()}
    </div>
    <button class="rdvx" data-tact="rdvdel" aria-label="Supprimer le rendez-vous">✕</button>
  </div>`;
}
function rdvAct(a) {
  if (!RDV) return;
  if (a === 'rdvsh') rdvShare(RDV);
  else if (a === 'rdvdel') {
    RDV = null;
    save('tvi3.rdv', null);
    renderToday();
  } else if (a === 'rdvmap') {
    go('vMap');
    focusOn(RDV.x, RDV.y, 5);
    if (findItem(RDV.id)) openSheet(RDV.id);
  } else if (a === 'rdvgo') {
    const it = findItem(RDV.id);
    if (it) setPlaceFromItem('to', RDV.id);
    else {
      extraOpt.to = ['xy:' + RDV.x + ',' + RDV.y, RDV.n];
      fillPlaces();
      $('#rTo').value = 'xy:' + RDV.x + ',' + RDV.y;
    }
    if (ME) $('#rFrom').value = 'gps:';
    setDep(depDefault());
    go('vToday');
    itMode('A');
    routeNow();
  }
}

/* ================= Demain ================= */
// Demain (Bellevarde) : ciel, températures, neige, rafales et conseils ; affiché dans la carte Météo
function wxTomorrowHTML() {
  if (!WX) return '';
  const d = tomorrowStr(),
    v = (k, h) => wxVal(1, k, h * 60, d);
  if (v('temperature_2m', 9) === null) return '';
  let sn = 0,
    night = 0;
  for (let h = 0; h < 24; h++) {
    const s = v('snowfall', h) || 0;
    sn += s;
    if (h < 8) night += s;
  }
  for (let h = 18; h < 24; h++) night += wxVal(1, 'snowfall', h * 60) || 0;
  const cl = [9, 10, 11, 12, 13, 14, 15, 16].map(h => v('cloud_cover', h)).filter(x => x !== null),
    cm = cl.reduce((a, b) => a + b, 0) / (cl.length || 1);
  const gm = Math.max(0, ...[9, 11, 13, 15].map(h => wxVal(2, 'wind_gusts_10m', h * 60, d) || 0)),
    c13 = v('weather_code', 13);
  const sky = cm < 25 ? 'Grand beau' : cm < 55 ? 'Soleil et nuages' : cm < 85 ? 'Plutôt nuageux' : 'Couvert';
  const tips = [];
  if (night >= 10)
    tips.push(
      `${Math.round(night)} cm de fraîche cette nuit : premières bennes pour la poudreuse, et les pistes damées seront parfaites.`
    );
  else if (cm < 25 && sn < 2)
    tips.push('Grand beau : commencez par les versants est, la neige de printemps décaille vers 10 h.');
  if (gm >= 70) tips.push('Vent fort en altitude : le glacier risque de fermer, prévoyez une journée plus basse.');
  if (cm >= 85) tips.push('Jour blanc probable : restez près des arbres (La Daille, Le Fornet, Les Brévières).');
  return html`<div class="mt4 wx">
      <div><small>Ciel</small><b class="fs20">${sky}</b><small>${c13 === null ? '' : WMO(c13)}</small></div>
      <div>
        <small>Bellevarde</small><b>${Math.round(v('temperature_2m', 9))}° / ${Math.round(v('temperature_2m', 13))}°</b
        ><small>9 h / 13 h</small>
      </div>
      <div><small>Neige 24 h</small><b>${Math.round(sn)} cm</b><small>rafales ${Math.round(gm)} km/h</small></div>
    </div>
    ${tips.map(t => html`<p class="ink m600 small">${t}</p>`)}`;
}

/* ================= Prêt à partir ? (la semaine avant le séjour) =================
 * Ce qui doit être fait à la maison, en wifi : sur les pistes le réseau manque souvent. */
const READY_DAYS = 7;
const isInstalled = () => navigator.standalone || matchMedia('(display-mode: standalone)').matches;
const readyOn = () => {
  const b = dDiff(todayStr(), STAY.from);
  return HOSTED && b >= 1 && b <= READY_DAYS;
};
const readyRow = (id, ok, t, sub, btn) =>
  html`<li class="rdy ${ok === null ? 'wait' : ok ? 'ok' : 'ko'}" id="${id}">
    <span class="rdyi" aria-hidden="true">${ok === null ? '…' : ok ? '✓' : '!'}</span>
    <div>
      <b>${t}</b><span class="vh">${ok === null ? ' : vérification' : ok ? ' : fait' : ' : à faire'}</span
      ><small>${sub}</small>${!ok && btn ? btn : ''}
    </div>
  </li>`;
export function tdReady() {
  if (!readyOn()) return '';
  const inst = isInstalled() || load('tvi3.instOk', false),
    has = done.size || fav.size || mine.length || trkDays().length || DAY.list.length || load('tvi3.plan', null),
    t = +load('tvi3.bkT', 0),
    bkOk = !has || (t && Date.now() - t < READY_DAYS * 864e5),
    wxOk = !!WX && Date.now() - WX.t < 12 * 3600e3,
    home = (VILLAGES.find(v => v[0] === ST.home) || [null, ST.home])[1];
  const rows = [
    readyRow(
      'rdyInst',
      inst,
      "Appli sur l'écran d'accueil",
      inst
        ? "Ouvrez-la toujours depuis l'icône."
        : IOS
          ? raw(
              "Dans Safari : <b>Partager</b> puis <b>Sur l'écran d'accueil</b>. Ensuite, ouvrez-la depuis l'icône (elle a ses propres données)."
            )
          : raw("Menu du navigateur : <b>Installer l'application</b>."),
      raw('<button class="btn ghost" data-tact="instok">C\'est fait</button>')
    ),
    readyRow(
      'rdyOff',
      null,
      'Carte détaillée hors ligne',
      'Vérification…',
      raw('<button class="btn acc" data-tact="readyoff">Télécharger la carte</button>')
    ),
    readyRow(
      'rdyGps',
      null,
      'Position GPS autorisée',
      'Vérification…',
      raw('<button class="btn ghost" data-tact="readygps">Tester le GPS</button>')
    ),
    readyRow(
      'rdyWx',
      wxOk,
      'Météo récente',
      wxOk
        ? freshLine(WX.t, 720, 'Prévision').replace(/<[^>]+>/g, '')
        : 'À actualiser cette semaine, une fois en wifi.',
      raw('<button class="btn ghost" data-tact="wx">Actualiser la météo</button>')
    ),
    readyRow(
      'rdyBk',
      bkOk,
      'Sauvegarde',
      !has
        ? "Rien à sauvegarder pour l'instant."
        : bkOk
          ? 'Faite cette semaine.'
          : t
            ? `Dernière il y a ${Math.floor((Date.now() - t) / 864e5)} jours.`
            : "Aucune pour l'instant : vos favoris et votre planning ne sont que sur ce téléphone.",
      raw('<button class="btn ghost" data-tact="bk">Exporter mes données</button>')
    ),
    html`<li class="rdy info">
      <span class="rdyi" aria-hidden="true">i</span>
      <div>
        <b>À vérifier</b
        ><small
          >Séjour ${$('#stayLbl').textContent.replace(/^Du/, 'du').replace(/\.$/, '')} · maison : ${home} · pistes
          jusqu'aux ${['', 'bleues', 'rouges', 'noires'][ST.lvl]}</small
        ><button class="btn ghost" data-tact="readyset">Modifier</button>
      </div>
    </li>`
  ];
  return html`<div class="card" id="tdReady">
    <h3>Prêt à partir ?</h3>
    <p class="small mt0">
      À faire cette semaine, à la maison et en wifi : sur les pistes, le réseau manque souvent. <span id="rdyN"></span>
    </p>
    <ul class="rdyl">
      ${rows}
    </ul>
  </div>`;
}
// la carte hors ligne et le GPS se vérifient en différé (lecture du cache, question au navigateur)
async function tdReadyCalc() {
  if (!$('#tdReady')) return;
  const set = (id, ok, sub, btn) => {
    const li = document.getElementById(id);
    if (!li) return;
    const tit = li.querySelector('b').textContent;
    li.outerHTML = readyRow(id, ok, tit, sub, btn);
  };
  try {
    if (!('caches' in window)) throw 0;
    const o = await offState();
    set(
      'rdyOff',
      o.ok,
      o.ok
        ? 'Prête : le plan marche sans réseau.'
        : o.have
          ? `Commencée (${o.pc} %) : à terminer en wifi.`
          : `${o.mo} Mo, à faire en wifi.`,
      html`<button class="btn acc" data-tact="readyoff">${o.have ? 'Reprendre' : 'Télécharger'} la carte</button>`
    );
  } catch (e) {
    set('rdyOff', false, 'Impossible à vérifier sur ce navigateur.', '');
  }
  let st = '';
  try {
    st = (await navigator.permissions.query({ name: 'geolocation' })).state;
  } catch (e) {}
  if (load('tvi3.gpsOk', 0) && st !== 'denied') st = 'granted';
  set(
    'rdyGps',
    st === 'granted',
    st === 'granted'
      ? 'Autorisée.'
      : st === 'denied'
        ? 'Refusée : ' + GEO_HELP + '.'
        : 'Touchez « Tester le GPS » et acceptez : sur les pistes, il faut répondre vite.',
    raw('<button class="btn ghost" data-tact="readygps">Tester le GPS</button>')
  );
  const L = [...document.querySelectorAll('#tdReady .rdy:not(.info)')],
    n = L.filter(li => li.classList.contains('ok')).length;
  $('#rdyN').textContent = n === L.length ? 'Tout est prêt.' : `${n} sur ${L.length} prêts.`;
}
function readyGps(b) {
  b.disabled = true;
  b.textContent = 'Recherche…';
  navigator.geolocation.getCurrentPosition(
    () => {
      save('tvi3.gpsOk', Date.now());
      tdReadyCalc();
    },
    e => {
      if (e.code !== 1) save('tvi3.gpsOk', Date.now()); // autorisée, mais pas de position (intérieur) : c'est bon
      tdReadyCalc();
    },
    { timeout: 20000, maximumAge: 600000 }
  );
}

/* ================= Installation ================= */
function tdInstall() {
  if (readyOn()) return ''; // déjà dans « Prêt à partir ? »
  if (!HOSTED || navigator.standalone || matchMedia('(display-mode: standalone)').matches || load('tvi3.instOk', false))
    return '';
  return tdCard(
    'Installer la carte',
    html`<p>
        ${
          IOS
            ? raw("Dans Safari, touchez <b>Partager</b> puis <b>Sur l'écran d'accueil</b>.")
            : raw(
                "Dans le menu du navigateur, choisissez <b>Installer l'application</b> ou <b>Ajouter à l'écran d'accueil</b>."
              )
        }
        Elle marchera sans réseau ; ouvrez-la ensuite toujours depuis l'icône.
      </p>
      <button class="btn ghost" data-tact="instok">C'est fait</button>`
  );
}

/* ================= Hors ligne ================= */
function netBadge() {
  $('#offB').hidden = navigator.onLine;
}
window.addEventListener('online', netBadge);
window.addEventListener('offline', netBadge);

// modifiées depuis d'autres fichiers (un import ne peut pas être réaffecté)
export const setTdFromV = v => (tdFromV = v); // pour les tests
