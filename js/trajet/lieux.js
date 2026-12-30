// @ts-check
/*
 * Départ et arrivée d'un trajet : listes de lieux, point choisi sur la carte, heure de départ, niveau.
 */
import { departParDefaut } from '../base/constantes.js';
import { ecouter, signaler } from '../base/evenements.js';
import { $, avertir, brut, GPS_DISPONIBLE, heureTexte, html } from '../base/outils.js';
import { minutesMaintenant } from '../base/temps.js';
import { VILLAGES } from '../base/plan-officiel.js';
import { ecrire, lire } from '../base/stockage.js';
import { changerModeChoix } from '../carte/toucher-carte.js';
import { afficherEcran } from '../ecrans/navigation.js';
import { mesPoints, POINTS, REGLAGES, REMONTEES, trouverElement } from '../etat.js';
import { afficherPreferences, resumePreferences } from './preferences.js';
// message sous le champ « À » ('' : l'effacer)
/** Liste concernée : De ou À. @typedef {'from' | 'to'} Champ */
/** Ce qu'on choisit dans Chercher : De, À, ou une étape de la journée (js/trajet/journee.js). @typedef {Champ | 'etape'} Choix */
/** @type {(t: string) => void} */
export function erreurArrivee(t) {
  $('#rToErr').textContent = t;
  $('#rToErr').hidden = !t;
  if (t) $('#rTo').setAttribute('aria-invalid', 'true');
  else $('#rTo').removeAttribute('aria-invalid');
}
// les options repliées se lisent dans leur titre : « Ski · rouges · départ 10:30 »
function resumerOptions() {
  const ski = REGLAGES.mode === 'ski',
    mode = { ski: 'Ski', fond: 'Ski de fond', pieton: 'À pied' }[/** @type {'ski'} */ (REGLAGES.mode)] || 'Ski';
  $('#rOptSum').textContent = [
    mode,
    ski && "jusqu'aux " + ['', 'bleues', 'rouges', 'noires'][REGLAGES.lvl],
    'départ ' + $('#rDep').value,
    ...resumePreferences(),
    REGLAGES.nobus && 'sans navette'
  ]
    .filter(Boolean)
    .join(' · ');
}
/** @type {Record<Champ, [valeur: string, nom: string] | null>} */
export let lieuxEnPlus = { from: null, to: null };
export function remplirLieux() {
  /** @type {(l: string, a: (string | number)[][]) => any} */
  const og = (l, a) =>
    html`<optgroup label="${l}">${a.map(([v, n]) => html`<option value="${v}">${n}</option>`)}</optgroup>`;
  const vil = VILLAGES.filter(v => v[0] !== 'valdaille').map(v => ['v:' + v[0], v[1]]);
  const rest = POINTS.filter(o => o.t === 'resto' && !o.vil && o.n)
    .sort((a, b) => a.n.localeCompare(b.n, 'fr'))
    .map(o => ['o:' + o.id, o.n]);
  const tops = REMONTEES.map((l, i) => /** @type {const} */ ([l, i]))
    .filter(([l]) => l.t !== 'Tapis' && !l.hide && l.t !== 'Fil neige' && !/^(Téléski|Télésiège|Télécabine)$/.test(l.n))
    .sort((a, b) => a[0].n.localeCompare(b[0].n, 'fr'));
  const my = mesPoints.map((/** @type {{ id: string, n: string }} */ m) => ['m:' + m.id, m.n]);
  const gpsO = GPS_DISPONIBLE ? og('Position', [['gps:', 'Ma position (GPS)']]) : '';
  for (const w of /** @type {Champ[]} */ (['from', 'to'])) {
    const sel = $(w === 'from' ? '#rFrom' : '#rTo');
    const cur = sel.value;
    const ex = lieuxEnPlus[w];
    sel.innerHTML = html`${
      w === 'to'
        ? brut('<option value="">Choisir l’arrivée…</option>')
        : brut('<option value="">Choisir le départ…</option>')
    }${og('Sur la carte', [['pick:', 'Choisir sur la carte…']])}${ex ? og('Point choisi', [ex]) : ''}${gpsO}${og('Maison', [['home:', 'Maison']])}${og('Villages', vil)}${og("Restaurants d'altitude", rest)}${og(
      'Haut des remontées',
      tops.map(([l, i]) => ['lt:' + i, l.n + ' (haut, ' + l.top + ' m)'])
    )}${og(
      'Bas des remontées',
      tops.map(([l, i]) => ['lb:' + i, l.n + ' (bas, ' + l.bot + ' m)'])
    )}${my.length ? og('Mes points', my) : ''}`;
    if (cur && [...sel.options].some(o => o.value === cur)) sel.value = cur;
  }
}
/** @type {(w: Choix, id: string) => void} */
export function choisirLieuDepuis(w, id) {
  const it = trouverElement(id);
  if (!it) return;
  let v, n;
  if (it.k === 'p') {
    v = 'pt:' + id; // une piste : départ et arrivée se font en haut (on vient la skier ou on part d'en haut)
    n = w === 'etape' ? it.n || 'Piste sans nom' : 'Départ de ' + (it.n || 'la piste');
  } else if (it.k === 'l') {
    v = (w === 'to' ? 'lb:' : 'lt:') + it.i;
    n = it.n + (w === 'to' ? ' (bas)' : ' (haut)');
  } else if (it.k === 'c') {
    v = 'xy:' + it.s[0][0] + ',' + it.s[0][1];
    n = w === 'etape' ? it.n : 'Départ : ' + it.n;
  } else {
    v = (it.own ? 'm:' : 'o:') + id;
    n = it.n || 'Point';
  }
  if (w !== 'etape') {
    lieuxEnPlus[w] = [v, n];
    remplirLieux();
  }
  choisirValeur(w, v, n);
}
// village (ou autre valeur de la liste) choisi dans l'écran Chercher
/** @type {(w: Choix, v: string, nom?: string) => void} */
export function choisirValeur(w, v, nom = '') {
  if (w === 'etape') return signaler('etape-choisie', v, nom);
  const sel = $(w === 'from' ? '#rFrom' : '#rTo');
  sel.value = sel.dataset.prev = v;
  if (w === 'to') erreurArrivee('');
}
/** @type {(w: Champ, x: number, y: number) => void} */
export function choisirSurCarte(w, x, y) {
  changerModeChoix(null);
  $('#pickhint').classList.remove('on');
  lieuxEnPlus[w] = ['xy:' + x + ',' + y, 'Point touché sur la carte'];
  remplirLieux();
  $(w === 'from' ? '#rFrom' : '#rTo').value = 'xy:' + x + ',' + y;
  afficherEcran('vToday');
  signaler('calculer-trajet');
}
// « Choisir sur la carte… » : une option des listes De / À (plus clair qu'une icône à côté)
/** @type {(w: Champ) => void} */
function commencerChoix(w) {
  changerModeChoix(w);
  afficherEcran('vMap');
  $('#pickhint').textContent =
    w === 'from' ? 'Touchez la carte pour choisir le départ' : "Touchez la carte pour choisir l'arrivée";
  $('#pickhint').classList.add('on');
}
for (const w of /** @type {Champ[]} */ (['from', 'to'])) {
  const sel = $(w === 'from' ? '#rFrom' : '#rTo');
  sel.addEventListener('focus', () => (sel.dataset.prev = sel.value));
  sel.addEventListener('change', () => {
    if (sel.value !== 'pick:') {
      sel.dataset.prev = sel.value;
      if (w === 'to') erreurArrivee('');
      signaler('trajet-change');
      return;
    }
    sel.value = sel.dataset.prev || (w === 'from' ? 'home:' : '');
    commencerChoix(w);
  });
}
/* Dernière arrivée demandée, proposée au prochain lancement. Une remontée est gardée par son identifiant : son rang dans
 * data.json change quand les données changent, et une autre remontée était alors proposée. */
/** @type {(v: string) => void} */
export function garderArrivee(v) {
  const [, sorte, rang] = /^(lt|lb):(\d+)$/.exec(v) ?? [];
  ecrire('tvi3.rto', rang ? `${sorte}:${REMONTEES[+rang]?.id}` : v);
}
function arriveeGardee() {
  const v = lire('tvi3.rto', ''),
    [, sorte, id] = /^(lt|lb):(.+)$/.exec(v) ?? [];
  // un ancien rang (« lt:12 ») ne correspond à aucun identifiant : rien n'est proposé
  return sorte ? `${sorte}:${REMONTEES.findIndex(l => l.id === id)}` : v;
}
export function preparerTrajet() {
  remplirLieux();
  $('#rFrom').value = 'home:';
  // dernière destination demandée (sinon rien d'imposé : « Choisir l'arrivée… »)
  const rto = arriveeGardee();
  $('#rTo').value = [...$('#rTo').options].some(o => o.value === rto) ? rto : '';
  changerDepart(departParDefaut());
  $('#rDep').addEventListener('input', () => changerDepart(null, true));
  $('#rDep').addEventListener('change', () => signaler('trajet-change'));
  changerNiveau(REGLAGES.lvl);
  changerMode(REGLAGES.mode);
  $('#rMode').onclick = (/** @type {any} */ e) => {
    const b = e.target.closest('[data-m]');
    if (!b || b.dataset.m === REGLAGES.mode) return;
    REGLAGES.mode = b.dataset.m;
    ecrire('tvi3.set', REGLAGES);
    changerMode(REGLAGES.mode);
    $('#rOut').innerHTML = '';
    signaler('heure-limite');
    signaler('aujourdhui');
  };
  $('#rLvl').onclick = (/** @type {any} */ e) => {
    const b = e.target.closest('[data-l]');
    if (b) {
      REGLAGES.lvl = +b.dataset.l;
      changerNiveau(REGLAGES.lvl);
      ecrire('tvi3.set', REGLAGES);
      signaler('trajet-change');
    }
  };
  $('#rSwap').onclick = () => {
    const a = $('#rFrom').value,
      b = $('#rTo').value;
    [lieuxEnPlus.from, lieuxEnPlus.to] = [lieuxEnPlus.to, lieuxEnPlus.from];
    remplirLieux();
    $('#rFrom').value = b;
    $('#rTo').value = a;
    erreurArrivee('');
    signaler('trajet-change');
  };
  $('#rNow').onclick = () => {
    // l'heure qu'il est vraiment, même le soir (avant, le bouton remettait 9:00) ; le message montre que c'est pris
    const m = minutesMaintenant();
    changerDepart(m);
    avertir('Départ maintenant : ' + heureTexte(m));
    signaler('trajet-change');
  };
  $('#rGo').onclick = () => signaler('trajet');
  document.querySelectorAll('.noBus').forEach(c => {
    /** @type {any} */ (c).checked = !!REGLAGES.nobus;
    /** @type {any} */ (c).onchange = () => {
      REGLAGES.nobus = /** @type {any} */ (c).checked;
      ecrire('tvi3.set', REGLAGES);
      /** @type {NodeListOf<any>} */ (document.querySelectorAll('.noBus')).forEach(x => (x.checked = REGLAGES.nobus));
      resumerOptions();
      signaler('trajet-change');
      signaler('heure-limite');
      signaler('aujourdhui');
    };
  });
  $('#rFrom').onchange = () => signaler('heure-limite');
}
/* Heure de départ du calcul de trajet. Posée au lancement, elle vieillissait avec l'appli restée ouverte
 * en arrière-plan : à 14 h, le trajet partait encore de 9 h (arrivée et fermetures fausses). Elle suit
 * donc l'heure, sauf si on l'a choisie soi-même (gardée 2 h, le temps de préparer un trajet). */
/** @type {(m: number | null, manual?: boolean) => void} */
export function changerDepart(m, manual) {
  const el = $('#rDep');
  if (m !== null) el.value = heureTexte(m);
  el.dataset.at = Date.now();
  el.dataset.manual = manual ? '1' : '';
  resumerOptions();
}
export function actualiserDepart() {
  const el = $('#rDep'),
    age = (Date.now() - (+el.dataset.at || 0)) / 60000;
  if (age > (el.dataset.manual ? 120 : 10)) changerDepart(departParDefaut());
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') actualiserDepart();
});
// Ski, ski de fond ou à pied : le niveau des pistes ne compte qu'à skis
/** @type {(m: string) => void} */
function changerMode(m) {
  document
    .querySelectorAll('#rMode button')
    .forEach(b => b.setAttribute('aria-pressed', String(/** @type {any} */ (b).dataset.m === m)));
  $('#rLvlF').hidden = m !== 'ski';
  $('#rModeNote').hidden = m === 'ski';
  afficherPreferences();
  resumerOptions();
}
/** @type {(l: number) => void} */
function changerNiveau(l) {
  document
    .querySelectorAll('#rLvl button')
    .forEach(b => b.setAttribute('aria-pressed', String(+(/** @type {any} */ (b).dataset.l) === l)));
  resumerOptions();
}
// toucher la carte en mode « choisir un lieu » (voir carte/toucher-carte.js)
ecouter('lieu-choisi', choisirSurCarte);
ecouter('mes-points', remplirLieux);
ecouter('preferences', () => {
  afficherPreferences();
  resumerOptions();
});
