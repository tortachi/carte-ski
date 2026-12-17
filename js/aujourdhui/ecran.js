/*
 * Écran « Aujourd'hui » : idée de journée, ordre des cartes selon l'heure, boutons.
 */
import { depDefault } from '../base/constantes.js';
import { ecouter } from '../base/evenements.js';
import { $, HOSTED, html, raw, showIn, toast } from '../base/outils.js';
import { IT } from '../base/plan-officiel.js';
import { load, save } from '../base/stockage.js';
import { nowMin, SIM, todayStr } from '../base/temps.js';
import { renderOff } from '../carte/fonds.js';
import { fermerFiche } from '../carte/panneau.js';
import { initSim } from '../donnees/essai.js';
import { backGuard } from '../donnees/retour.js';
import { bkExport, tdBackup } from '../donnees/sauvegarde.js';
import { applyGlove } from '../ecrans/affaires.js';
import { itMode, renderIt } from '../ecrans/idees.js';
import { go, quandEcran } from '../ecrans/navigation.js';
import { byId, DAY, done, DONEAT, ME, PANEL, PI, RDV_IN, setTD_IT, ST, STAY, WIDE } from '../etat.js';
import { gpsStart, watchId } from '../gps/suivi.js';
import { trkDays } from '../gps/traces.js';
import { optimizeDay } from '../meteo/journee-calcul.js';
import { renderDay } from '../meteo/journee.js';
import { fetchWx, WMO, WX, wxAlerts, wxVal } from '../meteo/meteo.js';
import { ctMin, setCT_M, sunOn } from '../meteo/soleil-neige.js';
import { wxCovers } from '../resume/fraicheur.js';
import { lastShow, tdLastCalc } from '../ski/derniere-descente.js';
import { makePlan, planDay, secWhy, stayDays } from '../ski/planning.js';
import { nearCat, nearGo, renderNear, setNearCat } from '../ski/plus-proche.js';
import { findMy, graphOr } from '../trajet/calcul.js';
import { fillPlaces, setDep } from '../trajet/lieux.js';
import { routeNow } from '../trajet/resultat.js';
import {
  dDiff,
  itUl,
  tdBest,
  tdCard,
  tdDead,
  tdDeadCalc,
  tdFromV,
  tdHead,
  tdIdeaPick,
  tdSlot,
  tdWx
} from './cartes.js';
import { netBadge, tdInstall } from './installation.js';
import { readyGps, tdReady, tdReadyCalc } from './pret.js';
import { dayLbl, RDV, rdvAct, rdvAsk, rdvCalc, rdvIn, rdvLive, rdvOpen, tdRdv } from './rendez-vous.js';
function tdIdea() {
  setTD_IT(null);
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
    if (ok) setTD_IT(t.id);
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
  setTD_IT(t.id);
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
  if (L.length) setTD_IT(null);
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
      first = out ? null : { pm: 'tdHome', eve: 'tdWx' }[slot] || (DAY.list.length ? 'tdDay' : 'tdGo');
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
    bkExport(b);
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
  if ($('#sheet').classList.contains('on')) fermerFiche();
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
  // demande à iOS de ne jamais effacer les données de l'appli (pistes, points, traces)
  try {
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist();
  } catch (e) {}
}
quandEcran('vToday', renderToday);
// redessiner l'écran s'il est affiché, quand la météo, la journée prévue, un rendez-vous… changent
ecouter('aujourdhui', () => {
  if ($('#vToday').classList.contains('on') && PI.length) renderToday();
});
