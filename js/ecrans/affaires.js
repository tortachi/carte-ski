/*
 * Liste d'affaires, mode éco et mode gants.
 */
import { $, avertir, brut, html, objet } from '../base/outils.js';
import { ecrire, lire } from '../base/stockage.js';
import { detailsCharges } from '../carte/fonds.js';
import { changerFAITES_LE, lireFaitesLe, REGLAGES } from '../etat.js';
import { changerSuiviGps, demarrerGps, suiviGps } from '../gps/suivi.js';
import { noteEnregistrement } from '../gps/traces.js';
import { quandEcran } from './navigation.js';
/* ================= Liste d'affaires, mode éco ================= */
const AFFAIRES = [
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
export function afficherAffaires() {
  const P = objet(lire('tvi3.pack', {}));
  const packN = () => {
    const n = AFFAIRES.filter((t, i) => P[i]).length;
    $('#packN').textContent = `(${n}/${AFFAIRES.length})`;
  };
  packN();
  $('#pack').innerHTML = html`${AFFAIRES.map(
    (t, i) =>
      html`<label class="my4 fw500 chk"><input type="checkbox" data-pk="${i}" ${P[i] ? 'checked' : ''} /> ${t}</label>`
  )}${brut('<button class="btn ghost mt6" id="packR">Tout décocher</button>')}`;
  $('#pack').onchange = e => {
    const i = e.target.dataset.pk;
    if (i === undefined) return;
    const P2 = objet(lire('tvi3.pack', {}));
    P2[i] = e.target.checked;
    ecrire('tvi3.pack', P2);
    Object.assign(P, P2);
    packN();
  };
  $('#packR').onclick = () => {
    ecrire('tvi3.pack', {});
    afficherAffaires();
  };
}
function appliquerEconomie() {
  const on = !!REGLAGES.eco;
  if (on) document.documentElement.dataset.theme = 'dark';
  else if (document.documentElement.dataset.theme === 'dark' && ECONOMIE_REGLEE)
    delete document.documentElement.dataset.theme;
  ECONOMIE_REGLEE = on;
  $('#b3d').hidden = on;
  $('#sEco').checked = on;
  noteEnregistrement();
  if (on) {
    $('#gHi2') && ($('#gHi2').innerHTML = '');
    detailsCharges.clear();
  }
  if (suiviGps !== null) {
    navigator.geolocation.clearWatch(suiviGps);
    changerSuiviGps(null);
    demarrerGps();
  }
}
let ECONOMIE_REGLEE = false;
$('#sGlove').onchange = e => {
  REGLAGES.glove = e.target.checked;
  ecrire('tvi3.set', REGLAGES);
  appliquerGants();
};
$('#sEco').onchange = e => {
  REGLAGES.eco = e.target.checked;
  ecrire('tvi3.set', REGLAGES);
  appliquerEconomie();
  avertir(REGLAGES.eco ? 'Mode économie activé' : 'Mode économie désactivé');
};
export function preparerAffaires() {
  changerFAITES_LE(lireFaitesLe());
  afficherAffaires();
  appliquerEconomie();
}

/* ================= Mode gants ================= */
export function appliquerGants() {
  document.body.classList.toggle('gloves', !!REGLAGES.glove);
  $('#sGlove').checked = !!REGLAGES.glove;
}
quandEcran('vMe', afficherAffaires);
