// @ts-check
/*
 * Rendez-vous à deux : lieu et heure, lien à partager.
 */
import { departParDefaut, projeter } from '../base/constantes.js';
import { signaler } from '../base/evenements.js';
import {
  $,
  avertir,
  brut,
  couper,
  dureeTexte,
  enMinutes,
  estHeure,
  estJour,
  GPS_DISPONIBLE,
  heureTexte,
  html,
  nomSur,
  partager
} from '../base/outils.js';
import { ecrire, lire } from '../base/stockage.js';
import { aujourdhui, demain, minutesMaintenant } from '../base/temps.js';
import { centrerSur } from '../carte/deplacement.js';
import { centreDe } from '../carte/geometrie.js';
import { fermerFiche, ouvrirFiche } from '../carte/panneau.js';
import { deprojeter } from '../carte/relief.js';
import { montrerQr } from '../donnees/qr-fenetre.js';
import { ouvrirItineraire } from '../ecrans/itineraire.js';
import { afficherEcran } from '../ecrans/navigation.js';
import { changerRENDEZ_VOUS_RECU, MA_POSITION, REGLAGES, trouverElement } from '../etat.js';
import { partagerPoint } from '../gps/partage.js';
import { boutonLocaliser, dijkstra, noeudsDuLieu, reseauOuNul } from '../trajet/calcul.js';
import { positionFiable } from '../logique/gps.js';
import { changerDepart, choisirLieuDepuis, lieuxEnPlus, remplirLieux } from '../trajet/lieux.js';
import { memeEndroit } from '../logique/marche.js';
import { horairesNavettes, optionsSoir } from '../trajet/horaires.js';
import { calculerTrajet, calculerTrajetProche } from '../trajet/resultat.js';
/* ================= Rendez-vous à deux ================= */
/** Rendez-vous : lieu (id, nom, position sur la carte), heure « 12:30 » et jour AAAA-MM-JJ. @typedef {{ id: string, n: string, x: number, y: number, t: string, d: string }} RendezVous */
/** @type {(r: any) => boolean} */
const rendezVousValide = r =>
  !!r &&
  typeof r.id === 'string' &&
  isFinite(r.x) &&
  isFinite(r.y) &&
  estHeure(r.t) &&
  estJour(r.d) &&
  typeof r.n === 'string';
/** @type {RendezVous | null} */
export let RENDEZ_VOUS = lire('tvi3.rdv', null);
/** Lieu choisi, avant l'heure. @type {{ id: string, x: number, y: number } | null} */
let rendezVousEnAttente = null;
if (!rendezVousValide(RENDEZ_VOUS)) RENDEZ_VOUS = null;
/** @type {(r: RendezVous) => boolean} */
const aVenir = r => r.d > aujourdhui() || (r.d === aujourdhui() && enMinutes(r.t) + 60 > minutesMaintenant());
export const rendezVousAVenir = () => RENDEZ_VOUS && aVenir(RENDEZ_VOUS);
/** @type {(d: string) => string} */
export const nomDuJour = d =>
  d === aujourdhui()
    ? "aujourd'hui"
    : d === demain()
      ? 'demain'
      : new Date(d + 'T12:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
/** @type {(id: string) => void} */
export function ouvrirRendezVous(id) {
  const it = id === 'me' ? MA_POSITION && { n: 'Ma position', x: MA_POSITION.x, y: MA_POSITION.y } : trouverElement(id);
  if (!it) return;
  const [x, y] = id === 'me' ? [it.x, it.y] : centreDe(it);
  rendezVousEnAttente = { id: id === 'me' ? 'sh' + Math.round(x) + '_' + Math.round(y) : id, x, y };
  $('#rdvOn').checked = false;
  choixHeureRendezVous();
  const m = minutesMaintenant();
  const t = m < 600 ? 750 : Math.min(Math.ceil((m + 40) / 15) * 15, 23 * 60 + 45);
  $('#rdvName').value = couper(it.n || 'Point de rendez-vous', 40);
  $('#rdvT').value = heureTexte(t);
  $('#rdvD').value = aujourdhui();
  $('#dlgRdv').classList.add('on');
}
function choixHeureRendezVous() {
  const on = $('#rdvOn').checked;
  $('#rdvWhen').hidden = !on;
  $('#rdvGo').textContent = on ? 'Enregistrer et envoyer' : 'Envoyer le lieu';
}
/** @type {(r: RendezVous) => string} */
function lienRendezVous(r) {
  const [lo, la] = deprojeter(r.x, r.y);
  return `${location.origin}${location.pathname}?pt=${la.toFixed(5)},${lo.toFixed(5)}&n=${encodeURIComponent(r.n)}&rdv=${r.t}&d=${r.d}`;
}
/** @type {(r: RendezVous) => Promise<void>} */
async function partagerRendezVous(r) {
  const text = `Rendez-vous ${nomDuJour(r.d)} à ${r.t.replace(':', 'h')} : ${r.n}`,
    url = lienRendezVous(r);
  await partager({ title: 'Rendez-vous ski', text, url }, 'Lien du rendez-vous copié');
}
export function lireRendezVousRecu() {
  try {
    const q = new URLSearchParams(location.search);
    const pt = q.get('pt'),
      t = q.get('rdv'),
      d = q.get('d');
    if (!pt || !estHeure(t) || !estJour(d)) return;
    const [la, lo] = pt.split(',').map(Number);
    if (!isFinite(la) || !isFinite(lo)) return;
    const [x, y] = projeter(lo, la);
    if (x < -3000 || x > 5000 || y < -3000 || y > 5000) return;
    const r = {
      id: 'sh' + Math.round(la * 1e5) + '_' + Math.round(lo * 1e5),
      n: nomSur(q.get('n'), 40, 'Rendez-vous'),
      x,
      y,
      t,
      d
    };
    // lien retrouvé trop tard : ne rien remplacer, le lieu s'ouvre quand même sur la carte (gps/partage.js)
    if (!aVenir(r)) {
      avertir(`Ce rendez-vous est passé : ${r.n}, ${nomDuJour(d)} à ${t}`);
      return;
    }
    changerRENDEZ_VOUS_RECU(true);
    // un rendez-vous à venir, différent, existe déjà : on demande avant de l'écraser (voir demanderRendezVous)
    if (rendezVousAVenir() && !(RENDEZ_VOUS.id === r.id && RENDEZ_VOUS.t === r.t && RENDEZ_VOUS.d === r.d)) {
      rendezVousRecu = r;
      return;
    }
    RENDEZ_VOUS = r;
    ecrire('tvi3.rdv', RENDEZ_VOUS);
  } catch (e) {}
}
/** @type {RendezVous | null} */
export let rendezVousRecu = null; // rendez-vous reçu par lien, en attente de confirmation
export function demanderRendezVous() {
  if (!rendezVousRecu) return;
  $('#rdvInTxt').textContent =
    `Vous avez déjà rendez-vous ${nomDuJour(RENDEZ_VOUS.d)} à ${RENDEZ_VOUS.t} : ${RENDEZ_VOUS.n}. Le lien reçu propose ${nomDuJour(rendezVousRecu.d)} à ${rendezVousRecu.t} : ${rendezVousRecu.n}.`;
  $('#dlgRdvIn').classList.add('on');
}
/** Heure d'arrivée si l'on part maintenant, quand on sera en retard (minutes). @type {number | null} */
let arriveePrevue = null;
export async function calculerRendezVous() {
  arriveePrevue = null;
  const o = $('#tdRdv');
  if (!o || !rendezVousAVenir() || RENDEZ_VOUS.d !== aujourdhui()) return;
  const T = enMinutes(RENDEZ_VOUS.t);
  if (!MA_POSITION) {
    o.innerHTML = GPS_DISPONIBLE
      ? brut('<button class="btn ghost" data-tact="gps">Quand partir ? (ma position)</button>')
      : '';
    return;
  }
  const G = await reseauOuNul();
  if (!G || !MA_POSITION || !RENDEZ_VOUS) return;
  const src = noeudsDuLieu(G, 'gps:', true),
    dst = noeudsDuLieu(G, 'xy:' + RENDEZ_VOUS.x + ',' + RENDEZ_VOUS.y);
  if (!src.length || !dst.length) return;
  if (!positionFiable(MA_POSITION)) {
    o.innerHTML = brut('<p class="small">Position GPS trop imprécise pour dire quand partir.</p>');
    return;
  }
  if (memeEndroit(src, dst) || Math.hypot(MA_POSITION.x - RENDEZ_VOUS.x, MA_POSITION.y - RENDEZ_VOUS.y) < 15) {
    o.innerHTML = brut('<p><b>Vous y êtes.</b></p>');
    return;
  }
  // après la fermeture des remontées : navettes à l'horaire et train violet
  const fermeture = enMinutes(REGLAGES.close),
    trajet = (/** @type {number} */ m) =>
      m > fermeture
        ? dijkstra(G, src, dst, m, REGLAGES.lvl, optionsSoir(G, true, m))
        : dijkstra(G, src, dst, m, REGLAGES.lvl, { navettes: horairesNavettes(G, m) });
  const ok = (/** @type {number} */ m) => {
    const R = trajet(m);
    return R && m + R.t / 60 <= T + 0.5; // arrondi : une navette qui arrive à l'heure pile convient
  };
  const now = minutesMaintenant();
  if (!ok(now)) {
    const R = trajet(now);
    arriveePrevue = R ? now + R.t / 60 : null;
    o.innerHTML = html`<div class="warn">
      ${R ? html`En partant maintenant, arrivée vers ${heureTexte(now + R.t / 60)} : prévenez l'autre.` : now > fermeture ? 'Pas de navette ni de train connu pour y être ce soir : demandez un taxi à votre hébergement ou à l’office de tourisme.' : 'Pas de trajet à votre niveau depuis votre position.'}
    </div>`;
    return;
  }
  let lo = now,
    hi = T;
  while (hi - lo > 2) {
    const m = (lo + hi) >> 1;
    ok(m) ? (lo = m) : (hi = m);
  }
  const R = trajet(lo),
    left = lo - 5 - now;
  o.innerHTML = html`<div class="res ${left < 10 ? 'bg-r' : 'bg-head'}">
    <div class="big">${left <= 0 ? 'Partez maintenant' : 'Partir avant ' + heureTexte(lo - 5)}</div>
    <div class="small resn">
      Trajet ${dureeTexte(R.t)} depuis votre position, marge de 5 min
      comprise${left > 0 ? ' · il reste ' + dureeTexte(left * 60) : ''}.
    </div>
  </div>`;
}
export function carteRendezVous() {
  if (!rendezVousAVenir()) return '';
  const today = RENDEZ_VOUS.d === aujourdhui(),
    left = enMinutes(RENDEZ_VOUS.t) - minutesMaintenant();
  return html`<div class="card rdvc">
    <h3>Rendez-vous ${nomDuJour(RENDEZ_VOUS.d)} à ${RENDEZ_VOUS.t}</h3>
    <p class="rdvn">${RENDEZ_VOUS.n}</p>
    ${today && left > 0 ? html`<p class="small mt0">dans ${dureeTexte(left * 60)}</p>` : ''}
    <div id="tdRdv"></div>
    <div class="row mt8">
      <button class="btn acc" data-tact="rdvgo">Itinéraire</button
      ><button class="btn ghost" data-tact="rdvmap">Sur la carte</button
      ><button class="btn ghost" data-tact="rdvsh">Renvoyer</button
      ><button class="btn ghost" data-tact="rdvqr">QR code</button
      >${today ? html`<button class="btn ghost" data-tact="rdvlate">Je suis en retard</button>` : ''}${boutonLocaliser()}
    </div>
    <button class="rdvx" data-tact="rdvdel" aria-label="Supprimer le rendez-vous">✕</button>
  </div>`;
}
/** @type {(a: string) => void} */
export function actionRendezVous(a) {
  if (!RENDEZ_VOUS) return;
  if (a === 'rdvsh') partagerRendezVous(RENDEZ_VOUS);
  else if (a === 'rdvqr') montrerQr(`Rendez-vous : ${RENDEZ_VOUS.n}, ${RENDEZ_VOUS.t}`, lienRendezVous(RENDEZ_VOUS));
  else if (a === 'rdvlate') {
    const m = arriveePrevue !== null && arriveePrevue > enMinutes(RENDEZ_VOUS.t) ? arriveePrevue : null;
    partager(
      {
        text: `Je serai en retard au rendez-vous de ${RENDEZ_VOUS.t.replace(':', 'h')} (${RENDEZ_VOUS.n}). ${m === null ? 'Je vous redis dès que je sais.' : `J'arrive vers ${heureTexte(m).replace(':', 'h')}.`}`
      },
      'Message copié'
    );
  } else if (a === 'rdvdel') {
    RENDEZ_VOUS = null;
    ecrire('tvi3.rdv', null);
    signaler('aujourdhui');
  } else if (a === 'rdvmap') {
    afficherEcran('vMap');
    centrerSur(RENDEZ_VOUS.x, RENDEZ_VOUS.y, 5);
    if (trouverElement(RENDEZ_VOUS.id)) ouvrirFiche(RENDEZ_VOUS.id);
  } else if (a === 'rdvgo') {
    const it = trouverElement(RENDEZ_VOUS.id);
    if (it) choisirLieuDepuis('to', RENDEZ_VOUS.id);
    else {
      lieuxEnPlus.to = ['xy:' + RENDEZ_VOUS.x + ',' + RENDEZ_VOUS.y, RENDEZ_VOUS.n];
      remplirLieux();
      $('#rTo').value = 'xy:' + RENDEZ_VOUS.x + ',' + RENDEZ_VOUS.y;
    }
    if (MA_POSITION) $('#rFrom').value = 'gps:';
    changerDepart(departParDefaut());
    afficherEcran('vToday');
    ouvrirItineraire();
    RENDEZ_VOUS.d === aujourdhui() ? calculerTrajetProche() : calculerTrajet();
  }
}
// Rendez-vous : formulaire, boutons des fenêtres (posés une fois par initialiserRendezVous(), appelée par js/main.js)
export function initialiserRendezVous() {
  $('#rdvOn').onchange = () => {
    choixHeureRendezVous();
    if ($('#rdvOn').checked) $('#rdvT').focus();
  };
  $('#fRdv').addEventListener('submit', (/** @type {Event} */ e) => {
    e.preventDefault();
    if (!rendezVousEnAttente) return;
    if (!$('#rdvOn').checked) {
      const n = nomSur($('#rdvName').value, 40, 'Point');
      $('#dlgRdv').classList.remove('on');
      partagerPoint(n, rendezVousEnAttente.x, rendezVousEnAttente.y);
      return;
    }
    const t = $('#rdvT').value,
      d = estJour($('#rdvD').value) ? $('#rdvD').value : aujourdhui();
    if (!estHeure(t)) {
      avertir('Choisissez une heure');
      return;
    }
    RENDEZ_VOUS = {
      id: rendezVousEnAttente.id,
      n: nomSur($('#rdvName').value, 40, 'Rendez-vous'),
      x: rendezVousEnAttente.x,
      y: rendezVousEnAttente.y,
      t,
      d
    };
    ecrire('tvi3.rdv', RENDEZ_VOUS);
    $('#dlgRdv').classList.remove('on');
    fermerFiche();
    avertir(`Rendez-vous ${nomDuJour(d)} à ${t}`);
    partagerRendezVous(RENDEZ_VOUS);
    signaler('aujourdhui');
  });
  $('#rdvCancel').onclick = () => $('#dlgRdv').classList.remove('on');
  $('#rdvInYes').onclick = () => {
    if (rendezVousRecu) {
      RENDEZ_VOUS = rendezVousRecu;
      ecrire('tvi3.rdv', RENDEZ_VOUS);
      avertir(`Rendez-vous remplacé : ${RENDEZ_VOUS.n}, ${nomDuJour(RENDEZ_VOUS.d)} à ${RENDEZ_VOUS.t}`);
    }
    rendezVousRecu = null;
    $('#dlgRdvIn').classList.remove('on');
    signaler('aujourdhui');
  };
  $('#rdvInNo').onclick = () => {
    rendezVousRecu = null;
    $('#dlgRdvIn').classList.remove('on');
    avertir('Rendez-vous actuel gardé');
  };
}
