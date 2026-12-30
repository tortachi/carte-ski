// @ts-check
/*
 * Écran « Séjour » : réglages (maison, rythme, attente, heures limites, dates), « Tout effacer ».
 */
import { NOM_CHEMIN } from '../base/chemins.js';
import { NOM_COULEUR, NOM_GROUPE, TYPES_POINTS } from '../base/constantes.js';
import { ecouter, signaler } from '../base/evenements.js';
import { $, avertir, brut, choisir, estHeure, estJour, html, largeurBarres } from '../base/outils.js';
import { VILLAGES } from '../base/plan-officiel.js';
import { SAISON } from '../base/saison.js';
import { cles, ecrire, supprimer } from '../base/stockage.js';
import { changerSejour, faites, favoris, mesPoints, PISTES, REGLAGES, SEJOUR, trouverElement } from '../etat.js';
import { afficherRythme } from '../gps/rythme.js';
import { changerENREGISTREMENT, oublierPosition, oublierTrace } from '../gps/suivi.js';
import { afficherPlanning } from '../ski/planning.js';
import { remplirLieux } from '../trajet/lieux.js';
import { afficherCarnet } from './carnet.js';
/* ================= Mon séjour ================= */
// ce qu'est un favori, en un mot : couleur de la piste, type de remontée, d'itinéraire ou de point
/** @type {(x: import('../etat.js').Element) => string} */
function sorteDe(x) {
  if (x.k === 'p') return NOM_COULEUR[x.c];
  if (x.k === 'l') return x.t;
  return x.k === 'c' ? NOM_CHEMIN[x.t] : (TYPES_POINTS[x.t] || TYPES_POINTS.vue)[2];
}
export function afficherSejour() {
  // les chiffres du séjour (#stats) sont calculés avec le carnet, jour par jour : afficherCarnet (js/ecrans/carnet.js)
  if ($('#vMe').classList.contains('on')) afficherCarnet();
  $('#bars').innerHTML = html`${['n', 'r', 'b', 'f', 'h'].map(c => {
    const all = PISTES.filter(p => p.c === c && p.n),
      t = all.length,
      d = all.filter(p => faites.has(p.id)).length;
    return html`<div class="bar">
      <span class="lab">${NOM_GROUPE[c]}</span
      ><span class="t"><i class="k-${c}" data-w="${t ? (d / t) * 100 : 0}"></i></span><span class="num">${d}/${t}</span>
    </div>`;
  })}`;
  $('#bars').hidden = !faites.size; // rien de fait : pas de barres à zéro
  largeurBarres($('#bars'));
  const fv = [...favoris].map(trouverElement).filter(Boolean);
  $('#favs').innerHTML = fv.length
    ? fv.map(
        x =>
          html`<div class="item">
            <button type="button" class="nm" data-act="show" data-id="${x.id}">
              <b>${x.n || 'Sans nom'}</b><small>${sorteDe(x)}</small></button
            ><button class="tg f" aria-pressed="true" aria-label="Retirer" data-act="fav" data-id="${x.id}">★</button>
          </div>`
      )
    : brut('<p class="lead">Touchez ☆ sur une piste, une remontée ou un resto.</p>');
  $('#mypts').innerHTML = mesPoints.length
    ? mesPoints.map(
        x =>
          html`<div class="item">
            <button type="button" class="nm" data-act="show" data-id="${x.id}">
              <b>${x.n}</b><small>${(TYPES_POINTS[x.t] || TYPES_POINTS.vue)[2]} · ${x.ts || ''}</small></button
            ><button class="tg" aria-label="Supprimer" data-act="del" data-id="${x.id}">✕</button>
          </div>`
      )
    : brut(
        '<p class="lead">Sur la carte, touchez « Ajouter un point » puis l\'endroit voulu : coin pique-nique, belle vue, lieu de rendez-vous…</p>'
      );
  $('#sHome').innerHTML = html`${VILLAGES.map(v => html`<option value="${v[0]}">${v[1]}</option>`)}`;
  $('#sHome').value = REGLAGES.home;
  document
    .querySelectorAll('#sPace button')
    .forEach(b =>
      b.setAttribute(
        'aria-pressed',
        String(+(/** @type {any} */ (b).dataset.p) === REGLAGES.pace && !REGLAGES.paceMesure)
      )
    );
  afficherRythme();
  $('#sWait').value = String(REGLAGES.wait);
  $('#sLink').value = REGLAGES.link;
  $('#sClose').value = REGLAGES.close;
  $('#sTard').value = String(REGLAGES.tard);
  afficherDates();
}
// vides tant que les dates ne sont pas choisies
const afficherDates = () => {
  $('#sFrom').value = SEJOUR.aSaisir ? '' : SEJOUR.from;
  $('#sTo').value = SEJOUR.aSaisir ? '' : SEJOUR.to;
};
const enregistrerReglages = () => {
  ecrire('tvi3.set', REGLAGES);
  remplirLieux();
  signaler('heure-limite');
};
// Dates du séjour : le dernier jour ne peut pas précéder le premier
const saisieSejour = () => {
  const a = $('#sFrom').value,
    b = $('#sTo').value;
  // premier choix : on attend la seconde date sans effacer la première
  if (SEJOUR.aSaisir && (!a || !b)) return;
  if (!estJour(a) || !estJour(b) || b < a) {
    afficherDates();
    avertir('Le dernier jour doit suivre le premier');
    return;
  }
  REGLAGES.from = a;
  REGLAGES.to = b;
  changerSejour();
  ecrire('tvi3.set', REGLAGES);
  afficherSejour();
  afficherPlanning();
};
// Infos pratiques : horaires du train violet, ceux du calcul de trajet (js/base/saison.js)
for (const sens of /** @type {const} */ (['versVal', 'versTignes']))
  $('#train-' + sens).textContent = SAISON.trainViolet[sens].map(h => h.replace(/^0/, '')).join(', ');
// Tout effacer : toutes les données du séjour (aussi les anciennes clés tvi2.*, sinon la migration
// les ferait réapparaître), mais pas les réglages ni l'affichage
const CLES_GARDEES = new Set([
  'tvi3.set',
  'tvi3.filt',
  'tvi3.bg',
  'tvi3.instOk',
  'tvi3.maisonSaison',
  'tvi3.tip3d',
  'tvi3.wx',
  'tvi3.err'
]);
function clesAEffacer() {
  const ks = [];
  for (const k2 of cles()) if (k2.startsWith('tvi2.') || (k2.startsWith('tvi3.') && !CLES_GARDEES.has(k2))) ks.push(k2);
  return ks;
}
ecouter('mes-points', afficherSejour);
ecouter('sejour', afficherSejour);
// Boutons et champs de l'écran Séjour : posés une fois, par initialiserReglages() (appelée par js/main.js)
export function initialiserReglages() {
  $('#sHome').onchange = (/** @type {any} */ e) => {
    REGLAGES.home = e.target.value;
    enregistrerReglages();
  };
  $('#sWait').onchange = (/** @type {any} */ e) => {
    REGLAGES.wait = choisir(+e.target.value, [1, 3, 6, 10], 6);
    enregistrerReglages();
  };
  $('#sTard').onchange = (/** @type {any} */ e) => {
    REGLAGES.tard = choisir(+e.target.value, [0, 15, 30, 45, 60], 0);
    enregistrerReglages();
  };
  $('#sLink').onchange = (/** @type {any} */ e) => {
    if (estHeure(e.target.value)) {
      REGLAGES.link = e.target.value;
      enregistrerReglages();
    } else e.target.value = REGLAGES.link;
  };
  $('#sClose').onchange = (/** @type {any} */ e) => {
    if (estHeure(e.target.value)) {
      REGLAGES.close = e.target.value;
      enregistrerReglages();
    } else e.target.value = REGLAGES.close;
  };
  $('#sFrom').onchange = saisieSejour;
  $('#sTo').onchange = saisieSejour;
  $('#sPace').onclick = (/** @type {any} */ e) => {
    const b = e.target.closest('[data-p]');
    if (!b) return;
    REGLAGES.pace = +b.dataset.p;
    REGLAGES.paceMesure = false;
    enregistrerReglages();
    afficherSejour();
  };
  $('#reset').onclick = () => $('#dlgReset').classList.add('on');
  $('#rCancel').onclick = () => $('#dlgReset').classList.remove('on');
  $('#fReset').addEventListener('submit', (/** @type {any} */ e) => {
    e.preventDefault();
    // la trace GPS gardée en mémoire ne doit pas être réécrite juste avant le rechargement
    changerENREGISTREMENT(false);
    oublierTrace();
    oublierPosition();
    clesAEffacer().forEach(supprimer);
    $('#dlgReset').classList.remove('on');
    avertir('Données effacées, rechargement…');
    setTimeout(() => location.reload(), 600);
  });
  // <main> ne défile jamais (seuls les panneaux défilent) : un défilement forcé par le navigateur
  // (lien d'ancre, champ qui prend le focus…) laisserait dépasser la fiche du bas et décalerait la carte
  $('main').addEventListener('scroll', (/** @type {any} */ e) => {
    if (e.target === e.currentTarget && (e.target.scrollTop || e.target.scrollLeft))
      e.target.scrollTop = e.target.scrollLeft = 0;
  });
}
