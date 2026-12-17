/*
 * « Prêt à partir ? » : la liste de la semaine avant le séjour.
 */
import { $, HOSTED, html, IOS, raw } from '../base/outils.js';
import { VILLAGES } from '../base/plan-officiel.js';
import { load, save } from '../base/stockage.js';
import { todayStr } from '../base/temps.js';
import { offState } from '../carte/fonds.js';
import { DAY, done, fav, mine, ST, STAY } from '../etat.js';
import { GEO_HELP } from '../gps/suivi.js';
import { trkDays } from '../gps/traces.js';
import { WX } from '../meteo/meteo.js';
import { freshLine } from '../resume/fraicheur.js';
import { dDiff } from './cartes.js';
/* ================= Prêt à partir ? (la semaine avant le séjour) =================
 * Ce qui doit être fait à la maison, en wifi : sur les pistes le réseau manque souvent. */
const READY_DAYS = 7;
const isInstalled = () => navigator.standalone || matchMedia('(display-mode: standalone)').matches;
export const readyOn = () => {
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
// état de la sauvegarde dans « Prêt à partir ? »
function bkTxt(has, bkOk, t) {
  if (!has) return "Rien à sauvegarder pour l'instant.";
  if (bkOk) return 'Faite cette semaine.';
  if (t) return `Dernière il y a ${Math.floor((Date.now() - t) / 864e5)} jours.`;
  return "Aucune pour l'instant : vos favoris et votre planning ne sont que sur ce téléphone.";
}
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
      bkTxt(has, bkOk, t),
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
export async function tdReadyCalc() {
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
export function readyGps(b) {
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
