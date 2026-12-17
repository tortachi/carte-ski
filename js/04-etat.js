/*
 * État global de l'appli et démarrage (init) :
 *  PI = pistes, LI = remontées, PO = points (data.json), byId = index par identifiant,
 *  done / fav / mine = pistes faites, favoris, points perso (stockage local, clés « tvi3.* »),
 *  ST = réglages, ME = dernière position GPS, X0/Y0/VW/VH = cadre de la carte.
 * init() est appelé par le module 12 une fois data.json chargé.
 */
import { SAISON } from './00-saison.js';
import { $, arr, cut, html, isDay, isHM, load, obj, pick, save, svg } from './01-outils.js';
import { EXTRA, PRJ, PT } from './02-constantes.js';
import { VILLAGES, planFix } from './03-plan-officiel.js';
import { draw, drawBg, focusOn, renderLayers } from './05-carte.js';
import { initRoute } from './06-trajet.js';
import { renderIt, renderList, renderMe } from './07-vues.js';
import { initExtras } from './10-gps.js';
import { initExtras2 } from './11-carnet.js';
import { initToday } from './12-aujourdhui.js';
/* ================= État ================= */
export let PI = [],
  LI = [],
  PO = [],
  OLD = {},
  byId = {};
export let SUNM = null,
  sunImg3 = null,
  ME = null,
  DAY,
  GUIDE = null,
  DONEAT = {};
export let done, fav, mine, filt, bgMode, ST;
// Séjour (dates affichées dans « Aujourd'hui », « Mon séjour » et le planning) et mise en page grand écran
export const STAY = { from: SAISON.sejour.du, to: SAISON.sejour.au };
export function setStay() {
  STAY.from = ST.from || SAISON.sejour.du;
  STAY.to = ST.to || SAISON.sejour.au;
  const day = d => new Date(d + 'T12:00').toLocaleDateString('fr-FR', { day: 'numeric' }),
    dayMonth = d => new Date(d + 'T12:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' }),
    sameMonth = STAY.from.slice(0, 7) === STAY.to.slice(0, 7);
  const el = $('#stayLbl');
  if (el) el.textContent = `Du ${sameMonth ? day(STAY.from) : dayMonth(STAY.from)} au ${dayMonth(STAY.to)}.`;
}
export const WIDE = matchMedia('(min-width:900px) and (min-height:560px)'),
  PANELS = ['vToday', 'vMe'];
export let PANEL = 'vToday';
export let X0, Y0, VW, VH, CX, CY;

export function bootFail(code) {
  const l = $('#loading');
  if (!l) return;
  l.innerHTML = html`<div class="tc pad20">
    <p>${code ? 'Un problème est survenu au démarrage.' : "La carte n'a pas pu se charger (réseau ?)."}</p>
    <button class="btn" id="bootRetry">Réessayer</button>
  </div>`;
  // pas de onclick="…" dans le HTML : la politique de sécurité (CSP, voir index.html) l'interdit
  $('#bootRetry').onclick = () => location.reload();
}

export function init(D) {
  PI = D.pistes;
  LI = D.lifts;
  PO = D.pois;
  OLD = D.old || {};
  EXTRA.forEach(([id, n, t, lo, la, nt]) => {
    const [x, y] = PRJ(lo, la);
    PO.push({ id, n, t, x, y, nt, cur: 1 });
  });
  planFix(PI, LI, PO);
  PI.forEach((p, i) => (byId[p.id] = { ...p, k: 'p', i }));
  LI.forEach((l, i) => (byId[l.id] = { ...l, k: 'l', i }));
  PO.forEach(o => (byId[o.id] = { ...o, k: 'o' }));
  // stockage + migration des versions précédentes
  const mig = ids => {
    const out = new Set();
    (ids || []).forEach(i => {
      if (byId[i]) out.add(i);
      else if (OLD[i]) out.add(OLD[i]);
    });
    return out;
  };
  const ids = v => arr(v).filter(i => typeof i === 'string');
  done = Array.isArray(load('tvi3.done', null)) ? new Set(ids(load('tvi3.done', []))) : mig(ids(load('tvi2.done', [])));
  fav = Array.isArray(load('tvi3.fav', null)) ? new Set(ids(load('tvi3.fav', []))) : mig(ids(load('tvi2.fav', [])));
  mine = cleanPois(load('tvi3.pois', null) ?? load('tvi2.pois', []));
  filt = Object.assign(
    { v: 1, b: 1, r: 1, n: 1, f: 1, l: 1, resto: 1, rvil: 1, pique: 1, vue: 1, mine: 1, serv: 1 },
    obj(load('tvi3.filt', {}))
  );
  bgMode = load('tvi3.bg', load('tvi2.bg', 'plan'));
  if (bgMode !== 'plan' && bgMode !== 'ortho') bgMode = 'plan';
  ST = Object.assign(
    { home: 'valdaille', pace: 1, wait: 6, link: SAISON.liaisons, close: SAISON.fermeture, lvl: 2 },
    obj(load('tvi3.set', {}))
  );
  // maison de la saison (js/00-saison.js) : appliquée une seule fois, ensuite c'est le choix du téléphone
  const setHome = obj(load('tvi3.set', {})).home,
    homeSaison = load('tvi3.maisonSaison', '');
  if (SAISON.maison && VILLAGES.some(v => v[0] === SAISON.maison) && homeSaison !== SAISON.maison) {
    ST.home = SAISON.maison;
    save('tvi3.maisonSaison', SAISON.maison);
    save('tvi3.set', ST); // sinon la maison n'était gardée que jusqu'au démarrage suivant
  } else if (!setHome && homeSaison && VILLAGES.some(v => v[0] === homeSaison)) {
    // téléphone où une ancienne version avait proposé une maison sans l'enregistrer : on la garde
    ST.home = homeSaison;
    save('tvi3.set', ST);
  }
  ST.home = pick(
    ST.home,
    VILLAGES.map(v => v[0]),
    'valdaille'
  );
  ST.pace = pick(+ST.pace, [0.65, 1, 1.4], 1);
  ST.wait = pick(+ST.wait, [1, 3, 6, 10], 6);
  ST.lvl = pick(+ST.lvl, [1, 2, 3], 2);
  if (!isHM(ST.link)) ST.link = SAISON.liaisons;
  if (!isHM(ST.close)) ST.close = SAISON.fermeture;
  // Dates du séjour choisies dans les réglages (sinon celles de js/00-saison.js)
  if (!isDay(ST.from) || !isDay(ST.to) || ST.to < ST.from) {
    delete ST.from;
    delete ST.to;
  }
  setStay();
  ST.eco = !!ST.eco;
  ST.glove = !!ST.glove;
  persist();
  let a = 1e9,
    b = 1e9,
    c = -1e9,
    d = -1e9;
  PI.forEach(p =>
    p.s.forEach(s => {
      for (let i = 0; i < s.length; i += 2) {
        a = Math.min(a, s[i]);
        c = Math.max(c, s[i]);
        b = Math.min(b, s[i + 1]);
        d = Math.max(d, s[i + 1]);
      }
    })
  );
  X0 = a - 40;
  Y0 = b - 40;
  VW = c - a + 80;
  VH = d - b + 80;
  CX = X0 + VW / 2;
  CY = Y0 + VH / 2;
  svg.setAttribute('viewBox', `${X0} ${Y0} ${VW} ${VH}`);
  $('#loading').remove();
  draw();
  drawBg();
  renderLayers();
  renderIt();
  renderList();
  renderMe();
  initRoute();
  initExtras();
  initExtras2();
  focusOn(720, 790, svg.clientWidth < 700 ? 2.3 : 1.3);
  initToday();
}
export const cleanPois = v =>
  arr(v)
    .filter(m => m && typeof m.id === 'string' && isFinite(m.x) && isFinite(m.y))
    .map(m => ({ ...m, n: cut(m.n || 'Point', 40), t: PT[m.t] ? m.t : 'rdv', x: +m.x, y: +m.y }));
// pistes faites, jour par jour : { id: 'AAAA-MM-JJ' } ; une date abîmée (sauvegarde modifiée) est ignorée
export const loadDoneAt = () => {
  const m = obj(load('tvi3.doneAt', {}));
  for (const k2 in m) if (!isDay(m[k2])) delete m[k2];
  return m;
};
export const persist = () => {
  save('tvi3.done', [...done]);
  save('tvi3.fav', [...fav]);
  save('tvi3.pois', mine);
};

// modifiées depuis d'autres fichiers (un import ne peut pas être réaffecté)
export const setDAY = v => (DAY = v);
export const setDONEAT = v => (DONEAT = v);
export const setGUIDE = v => (GUIDE = v);
export const setME = v => (ME = v);
export const setPANEL = v => (PANEL = v);
export const setSUNM = v => (SUNM = v);
export const setBgMode = v => (bgMode = v);
export const setDone = v => (done = v);
export const setFav = v => (fav = v);
export const setMine = v => (mine = v);
export const setSunImg3 = v => (sunImg3 = v);
