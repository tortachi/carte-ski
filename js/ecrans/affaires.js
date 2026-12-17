/*
 * Liste d'affaires, mode éco et mode gants.
 */
import { $, html, obj, raw, toast } from '../base/outils.js';
import { load, save } from '../base/stockage.js';
import { hLoaded } from '../carte/fonds.js';
import { loadDoneAt, setDONEAT, ST } from '../etat.js';
import { gpsStart, setWatchId, watchId } from '../gps/suivi.js';
import { trkNote } from '../gps/traces.js';
import { quandEcran } from './navigation.js';
/* ================= Liste d'affaires, mode éco ================= */
const PACK = [
  'Casque',
  'Masque et lunettes de soleil',
  'Crème solaire indice 50 et stick lèvres',
  'Gants + sous-gants',
  'Sous-couches et polaire',
  'Tour de cou / cagoule',
  'Forfaits',
  'Batterie externe et câble',
  'Carte vitale et assurance ski (secours sur piste payants)',
  'Petit sac à dos, gourde, en-cas',
  "Pièce d'identité, carte bancaire",
  'DVA, pelle, sonde (hors-piste uniquement)'
];
export function renderPack() {
  const P = obj(load('tvi3.pack', {}));
  const packN = () => {
    const n = PACK.filter((t, i) => P[i]).length;
    $('#packN').textContent = `(${n}/${PACK.length})`;
  };
  packN();
  $('#pack').innerHTML = html`${PACK.map(
    (t, i) =>
      html`<label class="my4 fw500 chk"><input type="checkbox" data-pk="${i}" ${P[i] ? 'checked' : ''} /> ${t}</label>`
  )}${raw('<button class="btn ghost mt6" id="packR">Tout décocher</button>')}`;
  $('#pack').onchange = e => {
    const i = e.target.dataset.pk;
    if (i === undefined) return;
    const P2 = obj(load('tvi3.pack', {}));
    P2[i] = e.target.checked;
    save('tvi3.pack', P2);
    Object.assign(P, P2);
    packN();
  };
  $('#packR').onclick = () => {
    save('tvi3.pack', {});
    renderPack();
  };
}
function applyEco() {
  const on = !!ST.eco;
  if (on) document.documentElement.dataset.theme = 'dark';
  else if (document.documentElement.dataset.theme === 'dark' && ECO_SET) delete document.documentElement.dataset.theme;
  ECO_SET = on;
  $('#b3d').hidden = on;
  $('#sEco').checked = on;
  trkNote();
  if (on) {
    $('#gHi2') && ($('#gHi2').innerHTML = '');
    hLoaded.clear();
  }
  if (watchId !== null) {
    navigator.geolocation.clearWatch(watchId);
    setWatchId(null);
    gpsStart();
  }
}
let ECO_SET = false;
$('#sGlove').onchange = e => {
  ST.glove = e.target.checked;
  save('tvi3.set', ST);
  applyGlove();
};
$('#sEco').onchange = e => {
  ST.eco = e.target.checked;
  save('tvi3.set', ST);
  applyEco();
  toast(ST.eco ? 'Mode économie activé' : 'Mode économie désactivé');
};
export function initExtras2() {
  setDONEAT(loadDoneAt());
  renderPack();
  applyEco();
}

/* ================= Mode gants ================= */
export function applyGlove() {
  document.body.classList.toggle('gloves', !!ST.glove);
  $('#sGlove').checked = !!ST.glove;
}
quandEcran('vMe', renderPack);
