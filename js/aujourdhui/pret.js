// @ts-check
/*
 * « Prêt à partir ? » : ce qui se prépare à la maison, avant le séjour.
 */
import { $, brut, EN_LIGNE_HTTPS, EST_IOS, html, installee } from '../base/outils.js';
import { VILLAGES } from '../base/plan-officiel.js';
import { ecrire, lire } from '../base/stockage.js';
import { aujourdhui } from '../base/temps.js';
import { etatHorsLigne } from '../carte/hors-ligne.js';
import { faites, favoris, mesPoints, REGLAGES, SEJOUR } from '../etat.js';
import { AIDE_GPS } from '../gps/suivi.js';
import { joursAvecTrace } from '../gps/traces.js';
import { METEO } from '../meteo/meteo.js';
import { texteFraicheur } from '../resume/fraicheur.js';
import { ecartJours } from './cartes.js';
/* ================= Prêt à partir ? =================
 * Ce qui doit être fait à la maison, en wifi : sur les pistes le réseau manque souvent. Deux temps : dès maintenant,
 * ce qui se fait une fois pour toutes (appli, carte, GPS), dans une carte qui se replie une fois tout prêt ; la
 * dernière semaine, la météo et la sauvegarde en plus, qui ne valent que si elles sont récentes. */
const JOURS_AVANT_PRET = 7;
export const pretAAfficher = () => {
  return EN_LIGNE_HTTPS && (SEJOUR.aSaisir || ecartJours(aujourdhui(), SEJOUR.from) >= 1);
};
const derniereSemaine = () => !SEJOUR.aSaisir && ecartJours(aujourdhui(), SEJOUR.from) <= JOURS_AVANT_PRET;
// dépliée à la première ouverture de l'écran, repliée une fois si tout est prêt ; ensuite, l'utilisateur décide
let dejaDepliee = false,
  dejaRepliee = false;
/** ok : fait, à faire, ou null pendant la vérification. @type {(id: string, ok: boolean | null, t: string, sub: string, btn: string) => string} */
const lignePret = (id, ok, t, sub, btn) =>
  html`<li class="rdy ${ok === null ? 'wait' : ok ? 'ok' : 'ko'}" id="${id}">
    <span class="rdyi" aria-hidden="true">${ok === null ? '…' : ok ? '✓' : ''}</span>
    <div>
      <b>${t}</b><span class="vh">${ok === null ? ' : vérification' : ok ? ' : fait' : ' : à faire'}</span
      ><small>${sub}</small>
    </div>
    ${!ok && btn ? btn : ''}
  </li>`;
// état de la sauvegarde dans « Prêt à partir ? »
/** t : heure de la dernière sauvegarde (ms), 0 si aucune. @type {(has: boolean, bkOk: boolean, t: number) => string} */
function texteSauvegarde(has, bkOk, t) {
  if (!has) return "Rien à sauvegarder pour l'instant.";
  if (bkOk) return 'Faite cette semaine.';
  if (t) return `Dernière il y a ${Math.floor((Date.now() - t) / 864e5)} jours.`;
  return "Aucune pour l'instant : vos favoris et votre planning ne sont que sur ce téléphone.";
}
export function cartePret() {
  if (!pretAAfficher()) return '';
  const inst = installee() || lire('tvi3.instOk', false),
    has = faites.size || favoris.size || mesPoints.length || joursAvecTrace().length || lire('tvi3.plan', null),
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
      brut('<button class="btn acc" data-tact="readyoff" aria-label="Télécharger la carte">Télécharger</button>')
    ),
    lignePret(
      'rdyGps',
      null,
      'Position GPS autorisée',
      'Vérification…',
      brut('<button class="btn ghost" data-tact="readygps" aria-label="Tester le GPS">Tester</button>')
    )
  ];
  const recentes = [
    lignePret(
      'rdyWx',
      wxOk,
      'Météo récente',
      wxOk ? texteFraicheur(METEO.t, 720, 'Prévision') : 'À actualiser cette semaine, une fois en wifi.',
      brut('<button class="btn ghost" data-tact="wx" aria-label="Actualiser la météo">Actualiser</button>')
    ),
    lignePret(
      'rdyBk',
      bkOk,
      'Sauvegarde',
      texteSauvegarde(has, bkOk, t),
      brut('<button class="btn ghost" data-tact="bk" aria-label="Exporter mes données">Exporter</button>')
    ),
    html`<li class="rdy info">
      <span class="rdyi" aria-hidden="true">i</span>
      <div>
        <b>À vérifier</b
        ><small
          >Séjour ${$('#stayLbl').textContent.replace(/^Du/, 'du').replace(/\.$/, '')} · maison : ${home} · pistes
          jusqu'aux ${['', 'bleues', 'rouges', 'noires'][REGLAGES.lvl]}</small
        >
      </div>
      <button class="btn ghost" data-tact="readyset">Modifier</button>
    </li>`
  ];
  if (!derniereSemaine()) {
    const ouvert = !dejaDepliee;
    dejaDepliee = true;
    return html`<details class="card tdsec" id="tdReady" ${ouvert ? brut('open') : ''}>
      <summary>
        <h3>Prêt à partir ? <span class="small" id="rdyN"></span></h3>
      </summary>
      <p class="small mt0">
        À faire une fois, chez vous, en wifi. La météo et la sauvegarde s'ajouteront ici la semaine du départ.
      </p>
      <progress class="rdyp" id="rdyP" max="1" value="0" aria-hidden="true"></progress>
      <ul class="rdyl">
        ${rows}
      </ul>
    </details>`;
  }
  return html`<div class="card" id="tdReady">
    <h3>Prêt à partir ?</h3>
    <p class="small mt0">
      À faire cette semaine, à la maison et en wifi : sur les pistes, le réseau manque souvent. <span id="rdyN"></span>
    </p>
    <progress class="rdyp" id="rdyP" max="1" value="0" aria-hidden="true"></progress>
    <ul class="rdyl">
      ${rows}${recentes}
    </ul>
  </div>`;
}
// la carte hors ligne et le GPS se vérifient en différé (lecture du cache, question au navigateur)
export async function verifierPret() {
  if (!$('#tdReady')) return;
  const set = (
    /** @type {string} */ id,
    /** @type {boolean} */ ok,
    /** @type {string} */ sub,
    /** @type {string} */ btn
  ) => {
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
      html`<button class="btn acc" data-tact="readyoff" aria-label="${o.have ? 'Reprendre' : 'Télécharger'} la carte">
        ${o.have ? 'Reprendre' : 'Télécharger'}
      </button>`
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
        : 'Touchez « Tester », puis acceptez.',
    brut('<button class="btn ghost" data-tact="readygps" aria-label="Tester le GPS">Tester</button>')
  );
  const L = [...document.querySelectorAll('#tdReady .rdy:not(.info)')],
    n = L.filter(li => li.classList.contains('ok')).length;
  $('#rdyN').textContent = n === L.length ? 'Tout est prêt.' : `${n} sur ${L.length} prêts.`;
  $('#rdyP').value = n / L.length;
  const carte = $('#tdReady');
  if (n === L.length && !dejaRepliee && carte.tagName === 'DETAILS') {
    dejaRepliee = true;
    carte.open = false;
  }
}
/** @type {(b: HTMLButtonElement) => void} */
export function pretGps(b) {
  b.disabled = true;
  b.removeAttribute('aria-label');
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
