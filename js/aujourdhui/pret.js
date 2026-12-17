/*
 * « Prêt à partir ? » : la liste de la semaine avant le séjour.
 */
import { $, brut, EN_LIGNE_HTTPS, EST_IOS, html } from '../base/outils.js';
import { VILLAGES } from '../base/plan-officiel.js';
import { ecrire, lire } from '../base/stockage.js';
import { aujourdhui } from '../base/temps.js';
import { etatHorsLigne } from '../carte/fonds.js';
import { faites, favoris, JOURNEE, mesPoints, REGLAGES, SEJOUR } from '../etat.js';
import { AIDE_GPS } from '../gps/suivi.js';
import { joursAvecTrace } from '../gps/traces.js';
import { METEO } from '../meteo/meteo.js';
import { ligneFraicheur } from '../resume/fraicheur.js';
import { ecartJours } from './cartes.js';
/* ================= Prêt à partir ? (la semaine avant le séjour) =================
 * Ce qui doit être fait à la maison, en wifi : sur les pistes le réseau manque souvent. */
const JOURS_AVANT_PRET = 7;
const estInstallee = () => navigator.standalone || matchMedia('(display-mode: standalone)').matches;
export const pretAAfficher = () => {
  const b = ecartJours(aujourdhui(), SEJOUR.from);
  return EN_LIGNE_HTTPS && b >= 1 && b <= JOURS_AVANT_PRET;
};
const lignePret = (id, ok, t, sub, btn) =>
  html`<li class="rdy ${ok === null ? 'wait' : ok ? 'ok' : 'ko'}" id="${id}">
    <span class="rdyi" aria-hidden="true">${ok === null ? '…' : ok ? '✓' : '!'}</span>
    <div>
      <b>${t}</b><span class="vh">${ok === null ? ' : vérification' : ok ? ' : fait' : ' : à faire'}</span
      ><small>${sub}</small>${!ok && btn ? btn : ''}
    </div>
  </li>`;
// état de la sauvegarde dans « Prêt à partir ? »
function texteSauvegarde(has, bkOk, t) {
  if (!has) return "Rien à sauvegarder pour l'instant.";
  if (bkOk) return 'Faite cette semaine.';
  if (t) return `Dernière il y a ${Math.floor((Date.now() - t) / 864e5)} jours.`;
  return "Aucune pour l'instant : vos favoris et votre planning ne sont que sur ce téléphone.";
}
export function cartePret() {
  if (!pretAAfficher()) return '';
  const inst = estInstallee() || lire('tvi3.instOk', false),
    has =
      faites.size ||
      favoris.size ||
      mesPoints.length ||
      joursAvecTrace().length ||
      JOURNEE.list.length ||
      lire('tvi3.plan', null),
    t = +lire('tvi3.bkT', 0),
    bkOk = !has || (t && Date.now() - t < JOURS_AVANT_PRET * 864e5),
    wxOk = !!METEO && Date.now() - METEO.t < 12 * 3600e3,
    home = (VILLAGES.find(v => v[0] === REGLAGES.home) || [null, REGLAGES.home])[1];
  const rows = [
    lignePret(
      'rdyInst',
      inst,
      "Appli sur l'écran d'accueil",
      inst
        ? "Ouvrez-la toujours depuis l'icône."
        : EST_IOS
          ? brut(
              "Dans Safari : <b>Partager</b> puis <b>Sur l'écran d'accueil</b>. Ensuite, ouvrez-la depuis l'icône (elle a ses propres données)."
            )
          : brut("Menu du navigateur : <b>Installer l'application</b>."),
      brut('<button class="btn ghost" data-tact="instok">C\'est fait</button>')
    ),
    lignePret(
      'rdyOff',
      null,
      'Carte détaillée hors ligne',
      'Vérification…',
      brut('<button class="btn acc" data-tact="readyoff">Télécharger la carte</button>')
    ),
    lignePret(
      'rdyGps',
      null,
      'Position GPS autorisée',
      'Vérification…',
      brut('<button class="btn ghost" data-tact="readygps">Tester le GPS</button>')
    ),
    lignePret(
      'rdyWx',
      wxOk,
      'Météo récente',
      wxOk
        ? ligneFraicheur(METEO.t, 720, 'Prévision').replace(/<[^>]+>/g, '')
        : 'À actualiser cette semaine, une fois en wifi.',
      brut('<button class="btn ghost" data-tact="wx">Actualiser la météo</button>')
    ),
    lignePret(
      'rdyBk',
      bkOk,
      'Sauvegarde',
      texteSauvegarde(has, bkOk, t),
      brut('<button class="btn ghost" data-tact="bk">Exporter mes données</button>')
    ),
    html`<li class="rdy info">
      <span class="rdyi" aria-hidden="true">i</span>
      <div>
        <b>À vérifier</b
        ><small
          >Séjour ${$('#stayLbl').textContent.replace(/^Du/, 'du').replace(/\.$/, '')} · maison : ${home} · pistes
          jusqu'aux ${['', 'bleues', 'rouges', 'noires'][REGLAGES.lvl]}</small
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
export async function verifierPret() {
  if (!$('#tdReady')) return;
  const set = (id, ok, sub, btn) => {
    const li = document.getElementById(id);
    if (!li) return;
    const tit = li.querySelector('b').textContent;
    li.outerHTML = lignePret(id, ok, tit, sub, btn);
  };
  try {
    if (!('caches' in window)) throw 0;
    const o = await etatHorsLigne();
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
  if (lire('tvi3.gpsOk', 0) && st !== 'denied') st = 'granted';
  set(
    'rdyGps',
    st === 'granted',
    st === 'granted'
      ? 'Autorisée.'
      : st === 'denied'
        ? 'Refusée : ' + AIDE_GPS + '.'
        : 'Touchez « Tester le GPS » et acceptez : sur les pistes, il faut répondre vite.',
    brut('<button class="btn ghost" data-tact="readygps">Tester le GPS</button>')
  );
  const L = [...document.querySelectorAll('#tdReady .rdy:not(.info)')],
    n = L.filter(li => li.classList.contains('ok')).length;
  $('#rdyN').textContent = n === L.length ? 'Tout est prêt.' : `${n} sur ${L.length} prêts.`;
}
export function pretGps(b) {
  b.disabled = true;
  b.textContent = 'Recherche…';
  navigator.geolocation.getCurrentPosition(
    () => {
      ecrire('tvi3.gpsOk', Date.now());
      verifierPret();
    },
    e => {
      if (e.code !== 1) ecrire('tvi3.gpsOk', Date.now()); // autorisée, mais pas de position (intérieur) : c'est bon
      verifierPret();
    },
    { timeout: 20000, maximumAge: 600000 }
  );
}
