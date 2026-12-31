// @ts-check
/*
 * Écran « Aujourd'hui » : ordre des cartes selon l'heure, boutons.
 */
import { departParDefaut } from '../base/constantes.js';
import { ecouter } from '../base/evenements.js';
import { $, avertir, brut, EN_LIGNE_HTTPS, faireDefilerVers, GPS_DISPONIBLE, html } from '../base/outils.js';
import { ecrire, lire } from '../base/stockage.js';
import { aujourdhui, DECALAGE_ESSAI, minutesMaintenant } from '../base/temps.js';
import { afficherHorsLigne } from '../carte/hors-ligne.js';
import { fermerFiche } from '../carte/panneau.js';
import { preparerEssai } from '../donnees/essai.js';
import { gererRetour } from '../donnees/retour.js';
import { exporterSauvegarde } from '../donnees/sauvegarde.js';
import { appliquerGants } from '../ecrans/affaires.js';
import { ouvrirItineraire } from '../ecrans/itineraire.js';
import { afficherEcran, quandEcran } from '../ecrans/navigation.js';
import { FAITES_LE, GRAND_ECRAN, MA_POSITION, PANNEAU, PISTES, RENDEZ_VOUS_RECU, SEJOUR } from '../etat.js';
import { preparerRetour } from '../gps/alerte-retour.js';
import { demarrerGps, suiviGps } from '../gps/suivi.js';
import { joursAvecTrace } from '../gps/traces.js';
import { carteAvalanche } from '../meteo/avalanche.js';
import { alertesMeteo, libelleTemps, METEO, telechargerMeteo, valeurMeteo } from '../meteo/meteo.js';
import { carteLiaisonsVent } from '../ouvertures/interface.js';
import { meteoCouvre } from '../resume/fraicheur.js';
import { afficherDerniereDescente, calculerDerniereDescente } from '../ski/derniere-descente.js';
import { afficherPlusProches, allerAuPlusProche, categorieProche, changerCategorieProche } from '../ski/plus-proche.js';
import { reseauOuNul } from '../trajet/calcul.js';
import { calculerTrajetProche } from '../trajet/resultat.js';
import {
  calculerHeureLimite,
  carteHeureLimite,
  positionConnue,
  positionPerimee,
  textePerimee
} from './heure-limite.js';
import { carteJour, carteMeteoJour, ecartJours, enteteJour, momentDeLaJournee } from './cartes.js';
import { afficherInstallation, etiquetteReseau } from './installation.js';
import { cartePret, pretGps, verifierPret } from './pret.js';
import {
  actionRendezVous,
  calculerRendezVous,
  carteRendezVous,
  demanderRendezVous,
  nomDuJour,
  ouvrirRendezVous,
  RENDEZ_VOUS,
  rendezVousAVenir,
  rendezVousRecu
} from './rendez-vous.js';
function carteResume() {
  const t = aujourdhui(),
    last = ecartJours(SEJOUR.to, t);
  if (last < 0 || (last === 0 && minutesMaintenant() < 900)) return '';
  if (!Object.keys(FAITES_LE).length && !joursAvecTrace().length) return '';
  return carteJour(
    last === 0 ? 'Dernier jour : votre résumé' : 'Votre résumé du séjour',
    brut(
      '<p>Une image avec la carte de vos traces, le dénivelé de chaque jour, vos records et vos défis, prête à envoyer.</p><button class="btn acc w100" data-tact="resume">Créer l\'image du séjour</button>'
    )
  );
}
// Météo en une ligne en haut de l'onglet ; toucher ouvre la carte Météo complète
function ligneMeteoJour() {
  if (!EN_LIGNE_HTTPS || DECALAGE_ESSAI || !METEO || !meteoCouvre()) return '';
  const m = Math.min(Math.max(minutesMaintenant(), 480), 1080),
    T = valeurMeteo(1, 'temperature_2m', m),
    C = valeurMeteo(1, 'weather_code', m);
  if (T === null) return '';
  const al = alertesMeteo();
  return html`<button class="tdwxl" data-tact="wxgo">
    <span
      >${libelleTemps(C)} · <b>${Math.round(T)}°</b> à
      Bellevarde${al.length ? html` · <span class="tdwxa">⚠ ${al[0].split(/[ :]/)[0]}</span>` : ''}</span
    ><span aria-hidden="true">›</span>
  </button>`;
}
// « Rentrer à la maison » : dans la carte « Itinéraire », sauf le matin où elle est à part, avant la météo
let premierAffichageJour = true;
export function afficherAujourdhui() {
  const slot = momentDeLaJournee();
  // les parties que l'utilisateur a dépliées restent dépliées quand l'écran se redessine
  // le bouton qui avait le focus est redessiné : on le lui rend (clavier, lecteur d'écran)
  const actif = $('#vToday').contains(document.activeElement) ? document.activeElement.id : '';
  const openIds = [
    ...document.querySelectorAll(
      '#tdTop details[open][id], #tdOut details[open][id], #tdItinOut details[open][id], #tdHomeOut details[open][id]'
    )
  ].map(d => d.id);
  $('#tdTop').innerHTML =
    html`${enteteJour()}${ligneMeteoJour()}${carteLiaisonsVent()}${carteAvalanche()}${cartePret()}${carteRendezVous()}${carteResume()}`;
  $('#tdItinOut').innerHTML = slot === 'am' ? '' : carteHeureLimite();
  $('#tdHomeOut').innerHTML = slot === 'am' ? carteHeureLimite(true) : '';

  // la météo : après la carte « Itinéraire » (et « Rentrer à la maison » le matin), sauf le soir où elle passe devant
  $('#tdOut').innerHTML = carteMeteoJour(true);
  if (slot === 'eve') $('#tdItin').before($('#tdOut'));
  else $('#tdHomeOut').after($('#tdOut'));
  openIds.forEach(id => {
    const d = document.getElementById(id);
    if (d) /** @type {any} */ (d).open = true;
  });
  if (actif && document.activeElement === document.body) document.getElementById(actif)?.focus({ preventScroll: true });
  if (premierAffichageJour) {
    premierAffichageJour = false;
    // À l'ouverture, la carte utile à ce moment est dépliée (les autres restent à un toucher) :
    // hors séjour, rien (« Prêt à partir ? », dépliée tant qu'il reste à faire, suffit) ; l'après-midi, le retour à la maison ;
    // le soir, la météo de demain ; sinon la journée prévue, ou à défaut « Aller à… ».
    // Dates pas encore choisies : comme pendant le séjour, l'heure limite de retour reste visible.
    const t = aujourdhui(),
      out = t < SEJOUR.from || t > SEJOUR.to,
      first = out ? null : slot === 'eve' ? 'tdWx' : 'tdItin';
    $('#tdItin').open = first === 'tdItin';
    if (first === 'tdWx' && $('#tdWx')) $('#tdWx').open = true;
  }
  calculerHeureLimite();
  calculerRendezVous();
  calculerDerniereDescente();
  verifierPret();
}
document.addEventListener('click', e => {
  const b = /** @type {any} */ (e.target).closest('[data-tact]');
  if (!b) return;
  e.preventDefault();
  const a = b.dataset.tact;
  if (a === 'rdv') {
    ouvrirRendezVous(b.dataset.id);
    return;
  }
  if (a.startsWith('rdv')) {
    actionRendezVous(a);
    return;
  }
  if (a === 'neargo') {
    allerAuPlusProche(b.dataset.id);
    return;
  }
  if (a === 'lastshow') {
    afficherDerniereDescente();
    return;
  }
  if (a === 'bk') {
    exporterSauvegarde();
    return;
  }
  if (a === 'readyoff') {
    afficherEcran('vMap');
    $('#lay').classList.add('on');
    afficherHorsLigne().then(() => faireDefilerVers($('#layOff')));
    return;
  }
  if (a === 'readygps') {
    pretGps(b);
    return;
  }
  if (a === 'readyset') {
    afficherEcran('vMe');
    setTimeout(() => {
      const d = $('#sReg > details');
      if (d) d.open = true;
      faireDefilerVers($('#sReg'));
    }, 60);
    return;
  }
  if (a === 'instok') {
    ecrire('tvi3.instOk', true);
    afficherAujourdhui();
    afficherInstallation();
    return;
  }
  if (a === 'wx') telechargerMeteo(true);
  else if (a === 'sos') afficherEcran('vSos');
  else if (a === 'wxgo') {
    const w = $('#tdWx');
    if (w) {
      if (w.tagName === 'DETAILS') w.open = true;
      faireDefilerVers(w);
    }
  } else if (a === 'homego') {
    ouvrirItineraire();
    if (!positionConnue()) {
      $('#rOut').innerHTML = brut(
        '<div class="warn">Pas encore de position : le GPS la fournit dès qu’il capte, puis touchez « Créer le trajet retour ».</div>'
      );
      return;
    }
    // sans position actuelle, le GPS est relancé : le trajet part en attendant de la dernière connue, avec son âge
    if (!MA_POSITION && GPS_DISPONIBLE) demarrerGps();
    if (positionPerimee()) {
      $('#rOut').innerHTML = html`<div class="warn" role="alert">
        ${textePerimee()} Le GPS cherche : touchez de nouveau « Créer le trajet retour » dès qu’il a trouvé, ou
        choisissez le départ dans la liste.
      </div>`;
      return;
    }
    preparerRetour(departParDefaut());
    calculerTrajetProche();
  } else if (a === 'gps') {
    if (suiviGps === null) demarrerGps();
    b.disabled = true;
    b.textContent = 'Recherche de votre position…';
    let n = 0;
    const iv = setInterval(() => {
      if (MA_POSITION || ++n > 30) {
        clearInterval(iv);
        if (MA_POSITION) {
          calculerHeureLimite();
          calculerRendezVous();
          calculerDerniereDescente();
        } else {
          b.disabled = false;
          b.textContent = 'Position introuvable, réessayer';
        }
      }
    }, 1000);
  }
});
// Échap : seul écouteur de l'appli, il ferme une chose à la fois (fenêtre, puis calques, puis fiche)
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape') return;
  const d = document.querySelector('.dlg.on');
  if (d) {
    d.classList.remove('on');
    return;
  }
  if ($('#lay').classList.contains('on')) {
    $('#layX').click();
    return;
  }
  if ($('#sheet').classList.contains('on')) fermerFiche();
});
/** Première ouverture du jour, sur téléphone : l'écran Aujourd'hui passe avant la carte. */
export const ouvreSurAujourdhui = () => !GRAND_ECRAN.matches && lire('tvi3.todaySeen', '') !== aujourdhui();
export function preparerAujourdhui() {
  if (preparerEssai()) return;
  appliquerGants();
  $('#nearTabs').onclick = (/** @type {any} */ e) => {
    const b = e.target.closest('button[data-c]');
    if (!b) return;
    changerCategorieProche(categorieProche === b.dataset.c ? null : b.dataset.c);
    afficherPlusProches();
  };
  reseauOuNul().then(G => {
    if (G && $('#vToday').classList.contains('on')) afficherAujourdhui();
  });
  GRAND_ECRAN.addEventListener('change', () => afficherEcran(GRAND_ECRAN.matches ? 'vMap' : PANNEAU));
  const t = aujourdhui(),
    first = lire('tvi3.todaySeen', '') !== t;
  ecrire('tvi3.todaySeen', t);
  etiquetteReseau();
  if (rendezVousRecu) demanderRendezVous();
  else if (RENDEZ_VOUS_RECU && rendezVousAVenir())
    avertir(`Rendez-vous reçu : ${RENDEZ_VOUS.n}, ${nomDuJour(RENDEZ_VOUS.d)} à ${RENDEZ_VOUS.t}`);
  if (GRAND_ECRAN.matches) afficherEcran('vMap');
  else if (first || RENDEZ_VOUS_RECU) afficherEcran('vToday');
  gererRetour();
  // demande à iOS de ne jamais effacer les données de l'appli (pistes, points, traces)
  try {
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist();
  } catch (e) {}
}
quandEcran('vToday', afficherAujourdhui);
// redessiner l'écran s'il est affiché, quand la météo, un rendez-vous… changent
ecouter('aujourdhui', () => {
  if ($('#vToday').classList.contains('on') && PISTES.length) afficherAujourdhui();
});
quandEcran('vMe', afficherInstallation);
