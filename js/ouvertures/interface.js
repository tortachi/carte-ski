// @ts-check
/*
 * Ouvertures des remontées à l'écran : pastille de l'en-tête et fenêtre « État des remontées », bloc de la
 * fiche d'une remontée (« Je la vois fermée »), bandeau d'annulation, carte « Liaisons et vent » de l'écran
 * Aujourd'hui, réglages. Le dessin sur la carte et le plan est dans carte-ouvertures.js.
 */
import { REMONTEES_EXPOSEES } from '../base/constantes.js';
import { ecouter, signaler } from '../base/evenements.js';
import { $, brut, cle, heureTexte, html } from '../base/outils.js';
import { ecrire } from '../base/stockage.js';
import { FUSEAU } from '../base/temps.js';
import { quandEcran } from '../ecrans/navigation.js';
import { parId, REGLAGES, REMONTEES } from '../etat.js';
import { CODES_FERMES } from '../logique/ouvertures.js';
import { PREVISION_ANCIENNE } from '../logique/vent.js';
import {
  annulerSignalement,
  etatRemontee,
  fraicheurOuvertures,
  ouverturesChangees,
  risqueVentDuJour,
  signalements,
  signalerRemontee
} from './etat-ouvertures.js';
import { telechargerOuvertures } from './recuperation.js';

/** @type {Record<import('../logique/ouvertures.js').CodeEtat, string>} */
const LIBELLES_ETAT = {
  o: 'ouverte',
  f: 'fermée',
  p: 'prévue',
  r: 'retardée',
  s: 'arrêtée, peut rouvrir',
  x: 'fermée pour la période',
  '?': 'état inconnu'
};
/** @type {Record<string, string>} */
const NOM_SOURCE = { tignes: 'Tignes', val: "Val d'Isère" };
/** @type {(id: string) => boolean} */
export const estFermee = id => {
  const r = etatRemontee(id);
  return !!r && CODES_FERMES.has(r.e);
};
/** @type {(l: { n: string }) => boolean} */
export const estExposee = l => REMONTEES_EXPOSEES.has(cle(l.n));
// « 10:42 » à l'heure de Paris, d'après une date ISO
/** @type {(s: string) => string} */
const heureIso = s => new Date(s).toLocaleTimeString('fr-FR', { timeZone: FUSEAU, hour: '2-digit', minute: '2-digit' });
/** @type {(m: number) => string} */
export const ageTexte = m => (m < 60 ? `il y a ${Math.max(1, Math.round(m))} min` : `il y a ${Math.round(m / 60)} h`);
// texte du vent pour une remontée exposée, ou ''
export function texteVent() {
  /** @type {any} */
  const v = risqueVentDuJour();
  if (!v.niveau) return '';
  const date = v.age > PREVISION_ANCIENNE ? ` (prévision reçue ${ageTexte(v.age)})` : '';
  return `Rafales ${Math.round(v.rafale)} km/h prévues vers ${heureTexte(v.heure)}${date}`;
}

/* ================= Pastille de l'en-tête ================= */
export function afficherPastille() {
  const b = $('#ouvB');
  if (!b) return;
  const f = fraicheurOuvertures(),
    nSig = Object.keys(signalements().s).length;
  // rien à dire : ni état reçu, ni signalement (avant la saison, réglage décoché…)
  b.hidden = f.niveau === 'essai' || (!f.genere && !nSig);
  b.className = 'ouvb ' + f.niveau;
  b.textContent =
    f.niveau === 'frais'
      ? `Remontées · ${heureIso(f.genere)}`
      : f.niveau === 'vieux'
        ? `Remontées · ${ageTexte(f.age)}`
        : 'Remontées · horaires habituels';
}

/* ================= Fenêtre « État des remontées » ================= */
function fenetreHTML() {
  const f = fraicheurOuvertures(),
    fermees = REMONTEES.filter(l => !l.hide && estFermee(l.id)),
    mes = Object.entries(signalements().s);
  const sources = f.sources
    ? Object.entries(f.sources).map(
        ([k, s]) =>
          html`<li>
            <b>${Object.hasOwn(NOM_SOURCE, k) ? NOM_SOURCE[k] : k}</b> :
            ${s.ok ? `${s.n} remontées suivies` : "pas d'information en direct, heures habituelles"}
          </li>`
      )
    : '';
  return html`<h3 class="dlgt" id="dlgOuvT">État des remontées</h3>
    <p class="small">
      ${f.niveau === 'essai' ? "Mode essai : l'état réel n'est pas utilisé." : f.genere ? html`Relevé à <b>${heureIso(f.genere)}</b> (${ageTexte(f.age)})${f.niveau === 'theorie' ? ' : trop ancien, le calcul utilise les heures habituelles.' : '.'}` : 'Aucun état reçu : le calcul utilise les heures habituelles (Séjour › Réglages).'}
    </p>
    ${
      sources &&
      html`<ul class="ouvl">
        ${sources}
      </ul>`
    }
    <h4>Fermées (${fermees.length})</h4>
    ${
      fermees.length
        ? html`<ul class="ouvl">
            ${fermees.map(l => html`<li><span aria-hidden="true">⛔</span> <button type="button" class="inh" data-act="show" data-id="${l.id}">${l.n}</button>${etatRemontee(l.id).source === 'sig' ? ' · signalée par vous' : ''}</li>`)}
          </ul>`
        : brut('<p class="small">Aucune remontée connue comme fermée.</p>')
    }
    ${
      mes.length
        ? html`<h4>Mes signalements du jour</h4>
            <ul class="ouvl">
              ${mes.map(([id, v]) => html`<li>${parId[id] ? parId[id].n : id} : ${v.e === 'f' ? 'fermée' : 'ouverte'} à ${heureTexte(v.a)} <button class="lnk" data-ouv="x" data-id="${id}">Annuler</button></li>`)}
            </ul>`
        : ''
    }
    <p class="small">
      Votre téléphone ne contacte pas la station : l'état est relayé par le site de l'appli (GitHub). Une remontée peut
      fermer à tout moment : fiez-vous aux panneaux.
    </p>
    <div class="row">
      <button class="btn acc" id="ouvMaj" type="button" ${navigator.onLine ? '' : brut('disabled')}>
        ${navigator.onLine ? 'Actualiser' : 'Pas de réseau'}</button
      ><button class="btn ghost" id="ouvFermer" type="button">Fermer</button>
    </div>`;
}
function ouvrirFenetre() {
  $('#dlgOuvC').innerHTML = fenetreHTML();
  $('#dlgOuv').classList.add('on');
  $('#ouvFermer').focus();
}

/* ================= Fiche d'une remontée ================= */
/** @param {import('../logique/itineraire.js').Remontee} it */
export function blocOuvertureFiche(it) {
  const r = etatRemontee(it.id),
    ferme = !!r && CODES_FERMES.has(r.e),
    vent = estExposee(it) && !ferme ? texteVent() : '',
    f = fraicheurOuvertures();
  const source = !r
    ? f.niveau === 'essai'
      ? 'Mode essai : heures habituelles.'
      : "Pas d'information en direct : heures habituelles."
    : r.source === 'sig'
      ? `Signalée ${r.e === 'f' ? 'fermée' : 'ouverte'} par vous aujourd'hui.`
      : `Source : station, relevé à ${heureIso(f.genere)}${r.h && r.e !== 'o' ? ` · ouverture ${r.h}` : ''}${r.fin ? ` · fermeture ${r.fin}` : ''}.`;
  return html`<div class="ouvf ${ferme ? 'ko' : ''}" role="status">
    <div>
      <b
        >${ferme ? '⛔ FERMÉE' : r ? LIBELLES_ETAT[r.e][0].toUpperCase() + LIBELLES_ETAT[r.e].slice(1) : 'État non vérifié'}</b
      >${ferme && r.e !== 'f' ? html` <span class="small">(${LIBELLES_ETAT[r.e]})</span>` : ''}
    </div>
    <div class="small">${source}</div>
    ${vent && html`<div class="small">💨 ${vent} : peut fermer avec le vent.</div>`}
    <div class="row mt6">
      <button class="btn ${ferme ? 'ghost' : 'bg-r'} f1" data-ouv="${ferme ? 'o' : 'f'}" data-id="${it.id}">
        Je la vois ${ferme ? 'OUVERTE' : 'FERMÉE'}</button
      >${r && r.source === 'sig' ? html`<button class="btn ghost" data-ouv="x" data-id="${it.id}">Annuler mon signalement</button>` : ''}
    </div>
    <div class="small">Votre signalement reste sur ce téléphone jusqu'à ce soir.</div>
  </div>`;
}
// Bandeau « Signalé. Trajet recalculé. Annuler », aussi pour une trace GPS supprimée (carte/fiche.js) (6 s, 10 s en mode gants : enlever un gant prend du temps)
let minuterieAnnuler = 0;
/** Autre bouton, autre durée : « Guider » vers l'étape suivante (trajet/journee.js). @type {(texte: string, defaire: () => void, opt?: { bouton?: string, duree?: number }) => void} */
export function bandeauAnnuler(texte, defaire, { bouton = 'Annuler', duree = REGLAGES.glove ? 10000 : 6000 } = {}) {
  const el = $('#ouvUndo');
  $('#ouvUndoT').textContent = texte;
  el.hidden = false;
  $('#ouvUndoB').textContent = bouton;
  $('#ouvUndoB').onclick = () => {
    el.hidden = true;
    defaire();
  };
  clearTimeout(minuterieAnnuler);
  minuterieAnnuler = setTimeout(() => (el.hidden = true), duree);
}
document.addEventListener('click', e => {
  const b = /** @type {any} */ (e.target).closest('[data-ouv]');
  if (!b) return;
  e.preventDefault();
  const id = b.dataset.id,
    a = b.dataset.ouv,
    avant = signalements().s[id];
  const remettre = () => (avant ? signalerRemontee(id, avant.e) : annulerSignalement(id));
  if (a === 'x') {
    annulerSignalement(id);
    bandeauAnnuler('Signalement annulé.', remettre);
  } else {
    signalerRemontee(id, a);
    bandeauAnnuler(`Signalée ${a === 'f' ? 'fermée' : 'ouverte'}. Trajets recalculés.`, remettre);
  }
  if ($('#dlgOuv').classList.contains('on')) $('#dlgOuvC').innerHTML = fenetreHTML();
});

/* ================= Écran Aujourd'hui : carte « Liaisons et vent » ================= */
// Affichée seulement quand il y a quelque chose à dire : vent prévu, liaison fermée, domaine en partie fermé
export function carteLiaisonsVent() {
  const v = risqueVentDuJour(),
    liaisons = REMONTEES.filter(l => !l.hide && estExposee(l)),
    fermees = liaisons.filter(l => estFermee(l.id)),
    suivies = REMONTEES.filter(l => !l.hide && etatRemontee(l.id)),
    nFermees = suivies.filter(l => estFermee(l.id)).length,
    partiel = suivies.length >= 10 && nFermees > suivies.length / 2;
  if (!v.niveau && !fermees.length && !partiel) return '';
  const f = fraicheurOuvertures();
  return html`<div class="card ouvc ${v.niveau === 2 || fermees.length ? 'fort' : ''}" role="status">
    <h3>Liaisons et vent</h3>
    ${partiel ? html`<p><b>Domaine partiellement ouvert</b> : ${nFermees} remontées fermées sur ${suivies.length} suivies.</p>` : ''}
    ${fermees.length ? html`<p>⛔ Fermée${fermees.length > 1 ? 's' : ''} : <b>${fermees.map(l => l.n).join(', ')}</b>. Les trajets les évitent.</p>` : ''}
    ${v.niveau ? html`<p>💨 ${texteVent()} : ${v.niveau === 2 ? 'les liaisons peuvent fermer. Voir « Rentrer à la maison » pour l’heure limite si elles ferment.' : 'les liaisons pourraient ralentir ou fermer.'}</p>` : ''}
    <p class="small">
      ${f.genere && f.niveau !== 'theorie' ? `État des remontées relevé à ${heureIso(f.genere)}.` : 'État des remontées : heures habituelles.'}
      Estimation : fiez-vous aux panneaux.
    </p>
  </div>`;
}

/* ================= Réglages ================= */
function afficherReglages() {
  if ($('#sOuv')) $('#sOuv').checked = !!REGLAGES.ouvLive;
  if ($('#sVent')) $('#sVent').checked = !!REGLAGES.vent;
}
quandEcran('vMe', afficherReglages);

/* ================= Quand l'état change ================= */
// Les écrans concernés se redessinent ; un trajet affiché est recalculé (ses remontées ont pu fermer).
ecouter('ouvertures', () => {
  afficherPastille();
  signaler('aujourdhui');
  signaler('heure-limite');
  signaler('trajet-change');
  const fiche = $('#sheet');
  if (fiche && fiche.classList.contains('on') && fiche.dataset.id && fiche.dataset.id.startsWith('l:'))
    signaler('fiche', fiche.dataset.id);
});
// l'état vieillit : la pastille passe de « 10:42 » à « il y a 1 h » sans nouvel événement
document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && afficherPastille());
window.addEventListener('online', afficherPastille);
window.addEventListener('offline', afficherPastille);
// Remontées fermées : bouton, fenêtre et réglages (posés une fois par initialiserOuvertures(), appelée par js/main.js)
export function initialiserOuvertures() {
  $('#ouvB').onclick = ouvrirFenetre;
  $('#dlgOuv').addEventListener('click', async (/** @type {any} */ e) => {
    if (e.target === $('#dlgOuv') || e.target.closest('#ouvFermer') || e.target.closest('[data-act="show"]'))
      $('#dlgOuv').classList.remove('on');
    if (e.target.closest('#ouvMaj')) {
      const b = $('#ouvMaj');
      b.disabled = true;
      b.textContent = 'Lecture…';
      const r = await telechargerOuvertures(true);
      if ($('#dlgOuv').classList.contains('on')) $('#dlgOuvC').innerHTML = fenetreHTML();
      if (r === 'reseau' && $('#ouvMaj')) $('#ouvMaj').textContent = 'Réseau trop faible, réessayez';
    }
  });
  $('#sOuv').onchange = (/** @type {any} */ e) => {
    REGLAGES.ouvLive = e.target.checked;
    ecrire('tvi3.set', REGLAGES);
    if (REGLAGES.ouvLive) telechargerOuvertures(true);
    ouverturesChangees();
  };
  $('#sVent').onchange = (/** @type {any} */ e) => {
    REGLAGES.vent = e.target.checked;
    ecrire('tvi3.set', REGLAGES);
    ouverturesChangees();
  };
}
