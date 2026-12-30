// @ts-check
/*
 * Mode essai : faire comme si on était pendant le séjour.
 */
import { $, avertir, enMinutes, estJour, faireDefilerVers, heureTexte, html, objet } from '../base/outils.js';
import { cles, ecrire, ecrireBrut, lire, lireBrut, supprimer } from '../base/stockage.js';
import {
  ajouterJours,
  aujourdhui,
  DECALAGE_ESSAI,
  FUSEAU,
  heureParis,
  jourDe,
  maintenant,
  minutesMaintenant
} from '../base/temps.js';
import { afficherEcran } from '../ecrans/navigation.js';
import { SEJOUR } from '../etat.js';
import { ENREGISTREMENT } from '../gps/suivi.js';
/*
 * Données et fonctionnement de fond : mode essai, sauvegarde (export / import), onglets multiples,
 * bouton « retour », journal des erreurs, place prise par les données, fenêtres (clavier, lecteur d'écran).
 */
/* ================= Mode essai : faire comme si on était pendant le séjour =================
 * L'horloge décalée est dans js/base/temps.js (DECALAGE_ESSAI, maintenant). Au lancement, on garde une copie des données
 * (sauf traces GPS, météo et journal des erreurs) ; à l'arrêt, on la remet : rien de l'essai ne reste. */
const CLE_ESSAI = 'tvi3.sim',
  CLE_ESSAI_SAUVEGARDE = 'tvi3.simBk',
  horsEssai = (/** @type {string} */ k2) =>
    k2.startsWith('tvi3.trk.') ||
    k2.startsWith('tvi3.trkq.') ||
    ['tvi3.wx', 'tvi3.ouv', 'tvi3.bera', 'tvi3.err', 'tvi3.rec', CLE_ESSAI, CLE_ESSAI_SAUVEGARDE].includes(k2);
function clesEssai() {
  const ks = [];
  for (const k2 of cles()) if (k2.startsWith('tvi3.') && !horsEssai(k2)) ks.push(k2);
  return ks;
}
// d = « AAAA-MM-JJ », m = minutes depuis minuit, heure de la station
/** @type {(d: string, m: number) => void} */
export function demarrerEssai(d, m) {
  if (!estJour(d) || !Number.isFinite(m)) return;
  if (ENREGISTREMENT) {
    avertir("Arrêtez d'abord l'enregistrement GPS");
    return;
  }
  // la copie n'est faite qu'au premier lancement : changer de jour pendant l'essai garde l'état d'avant l'essai
  if (!DECALAGE_ESSAI) {
    if (lireBrut(CLE_ESSAI_SAUVEGARDE) !== null) return avertir(COPIE_EN_ATTENTE, true);
    /** @type {Record<string, string | null>} */
    const bk = {};
    clesEssai().forEach(k2 => (bk[k2] = lireBrut(k2)));
    if (!ecrire(CLE_ESSAI_SAUVEGARDE, bk)) {
      avertir("Mémoire pleine : impossible de lancer l'essai");
      return;
    }
  }
  if (!ecrire(CLE_ESSAI, { off: heureParis(d, m * 60) - Date.now() })) return;
  ecrire('tvi3.todaySeen', '');
  location.reload();
}
/**
 * Remet les données copiées avant l'essai ; ce qui ne rentre pas (mémoire pleine) reste dans la copie, jamais effacé.
 * @type {(bk: Record<string, any>) => boolean} true si tout est remis
 */
function remettreCopie(bk) {
  let reste = Object.entries(bk).filter(([, v]) => typeof v === 'string');
  for (;;) {
    const rates = reste.filter(([k2, v]) => !ecrireBrut(k2, v));
    if (!rates.length) {
      supprimer(CLE_ESSAI_SAUVEGARDE);
      return true;
    }
    // la copie réduite à ce qui manque libère de la place : on réessaie tant que cela avance
    ecrireBrut(CLE_ESSAI_SAUVEGARDE, JSON.stringify(Object.fromEntries(rates)));
    if (rates.length === reste.length) return false;
    reste = rates;
  }
}
const COPIE_EN_ATTENTE =
  'Mémoire pleine : une partie de vos données d’avant l’essai reste à remettre. Libérez de la place sur le téléphone, puis rouvrez l’appli';
/** @type {(quiet?: boolean) => void} */
export function arreterEssai(quiet) {
  clearInterval(minuterieEssai);
  const bk = lire(CLE_ESSAI_SAUVEGARDE, null);
  let remis = true;
  // copie illisible : on garde les données telles qu'elles sont, plutôt que de tout effacer
  if (bk && typeof bk === 'object') {
    clesEssai().forEach(supprimer); // d'abord : cela fait la place de ce qu'on remet
    remis = remettreCopie(bk);
  } else supprimer(CLE_ESSAI_SAUVEGARDE);
  supprimer(CLE_ESSAI);
  ecrire('tvi3.todaySeen', '');
  if (!remis) avertir(COPIE_EN_ATTENTE, true);
  else if (!quiet) avertir('Essai terminé : tout est comme avant');
  setTimeout(() => location.reload(), quiet ? 0 : remis ? 600 : 5000);
}
/** Au lancement, copie encore en attente : nouvel essai ; true si l'appli se recharge avec les données remises. */
function finirRemise() {
  if (DECALAGE_ESSAI || lireBrut(CLE_ESSAI_SAUVEGARDE) === null) return false;
  if (remettreCopie(objet(lire(CLE_ESSAI_SAUVEGARDE, null)))) {
    location.reload();
    return true;
  }
  avertir(COPIE_EN_ATTENTE, true);
  return false;
}
const texteEssai = () =>
  new Date(maintenant()).toLocaleDateString('fr-FR', {
    timeZone: FUSEAU,
    weekday: 'short',
    day: 'numeric',
    month: 'short'
  }) +
  ' ' +
  heureTexte(minutesMaintenant());
// version courte pour le bandeau, qui doit tenir à côté du titre sur un petit écran : « 21/03 12:30 »
const texteEssaiCourt = () =>
  aujourdhui().slice(8, 10) + '/' + aujourdhui().slice(5, 7) + ' ' + heureTexte(minutesMaintenant());
function afficherEssai() {
  const b = $('#simB');
  b.hidden = !DECALAGE_ESSAI;
  document.body.classList.toggle('sim', !!DECALAGE_ESSAI);
  if (DECALAGE_ESSAI) {
    b.textContent = 'Essai · ' + texteEssaiCourt();
    b.setAttribute('aria-label', `Mode essai : l'appli se croit le ${texteEssai()}. Toucher pour l'arrêter.`);
  }
  $('#simStop').hidden = !DECALAGE_ESSAI;
  $('#simGo').textContent = DECALAGE_ESSAI ? "Changer l'heure de l'essai" : "Lancer l'essai";
  const d2 = ajouterJours(SEJOUR.from, 1);
  const Q = [
    ...(SEJOUR.aSaisir ? [] : [[ajouterJours(SEJOUR.from, -3), 600, 'Trois jours avant']]),
    [d2, 510, '2e jour · 8 h 30'],
    [d2, 750, '2e jour · 12 h 30'],
    [d2, 960, '2e jour · 16 h'],
    [d2, 1170, '2e jour · 19 h 30'],
    [SEJOUR.to, 960, 'Dernier jour · 16 h']
  ];
  $('#simQuick').innerHTML = html`${Q.map(
    ([d, m, t]) => html`<button class="btn ghost" data-simd="${d}" data-simm="${m}">${t}</button>`
  )}`;
  if (!$('#simD').value) {
    $('#simD').value = DECALAGE_ESSAI ? aujourdhui() : d2;
    $('#simH').value = DECALAGE_ESSAI ? heureTexte(minutesMaintenant()) : '12:30';
  }
}
let minuterieEssai = 0; // texte du bouton « Essai » rafraîchi ; arrêtée avec l'essai
export function preparerEssai() {
  if (finirRemise()) return true;
  // garde-fou : le vrai séjour a commencé, l'essai s'arrête tout seul
  if (DECALAGE_ESSAI && !SEJOUR.aSaisir && jourDe(Date.now()) >= SEJOUR.from) {
    arreterEssai(true);
    return true;
  }
  afficherEssai();
  if (DECALAGE_ESSAI) {
    clearInterval(minuterieEssai);
    minuterieEssai = setInterval(
      () => ($('#simB').hidden ? 0 : ($('#simB').textContent = 'Essai · ' + texteEssaiCourt())),
      30000
    );
  }
  $('#simQuick').onclick = (/** @type {any} */ e) => {
    const b = e.target.closest('[data-simd]');
    if (b) demarrerEssai(b.dataset.simd, +b.dataset.simm);
  };
  $('#simGo').onclick = () => {
    const m = enMinutes($('#simH').value);
    if (!estJour($('#simD').value) || m === null) {
      avertir('Choisissez un jour et une heure');
      return;
    }
    demarrerEssai($('#simD').value, m);
  };
  $('#simStop').onclick = () => arreterEssai();
  $('#simB').onclick = () => {
    afficherEcran('vMe');
    setTimeout(() => faireDefilerVers($('#sSim')), 60);
  };
  return false;
}
