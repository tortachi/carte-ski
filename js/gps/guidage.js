// @ts-check
/*
 * Guidage GPS pas à pas le long d'un trajet.
 */
import { CSS_COULEUR, NOM_COULEUR } from '../base/constantes.js';
import { ecouter, signaler } from '../base/evenements.js';
import { $, avertir, distanceTexte, GPS_DISPONIBLE, heureTexte } from '../base/outils.js';
import { minutesMaintenant } from '../base/temps.js';
import { carteBougee, suivreSurCarte } from '../carte/deplacement.js';
import { changerGUIDAGE, GUIDAGE, MA_POSITION, REGLAGES } from '../etat.js';
import { positionFiable } from '../logique/gps.js';
import { noeudsAPied } from '../logique/marche.js';
import { masquerSoleil } from '../meteo/soleil-neige.js';
import { estFermee } from '../ouvertures/interface.js';
import { estSoir, horairesNavettes, minutesSoir, optionsSoir } from '../trajet/horaires.js';
import { reseauOuNul } from '../trajet/calcul.js';
import { trajetChoisi, trajetSansEvites } from '../trajet/preferences.js';
import { resumerTrajet } from '../trajet/etapes.js';
import { changerDernierTrajet, coordonneesTrajet, dernierTrajet, dessinerTrajet } from '../trajet/trace.js';
import { annoncer, oublierAnnonces, reArmer, taire } from './voix.js';
import { demarrerGps, garderEcranAllume, liberEcran } from './suivi.js';
/* ================= Guidage GPS ================= */
// Position actuelle utilisable : reçue il y a moins de 2 minutes, et assez précise pour savoir sur quelle piste on est
const AGE_MAX = 120e3;
const positionSure = () => positionFiable(MA_POSITION) && !(Date.now() - MA_POSITION.t > AGE_MAX);
/** @typedef {import('../trajet/etapes.js').Etape} Etape */
/** @type {ReturnType<typeof setInterval> | 0} */
let minuterieGuidage = 0;
/** @type {(steps: Etape[], opt?: import('../etat.js').OptionsGuidage) => void} */
export function demarrerGuidage(steps, opt) {
  if (!GPS_DISPONIBLE) return;
  // départ et arrivée au même point du réseau : rien à suivre
  if (!steps.some(s => s.pts.length)) {
    if (GUIDAGE) arreterGuidage();
    avertir('Vous y êtes déjà');
    signaler('guidage-arrive', opt ?? {});
    return;
  }
  demarrerGps();
  /** @type {number[]} */
  const P = [];
  /** @type {number[]} */
  const cum = [];
  /** @type {number[]} */
  const sIdx = [];
  /** @type {number[]} */
  const tps = [];
  let L = 0,
    avant = 0;
  steps.forEach((st, i) => {
    const debut = P.length / 2,
      L0 = L;
    for (let j = 0; j < st.pts.length; j += 2) {
      const x = st.pts[j],
        y = st.pts[j + 1];
      if (P.length) {
        const lx = P[P.length - 2],
          ly = P[P.length - 1];
        L += Math.hypot(x - lx, y - ly) * 10;
      }
      P.push(x, y);
      cum.push(L);
      sIdx.push(i);
    }
    // durée de l'étape répartie selon la distance
    for (let k = debut; k < cum.length; k++) tps.push(avant + (st.sec * (cum[k] - L0)) / Math.max(1, L - L0));
    avant += st.sec;
  });
  changerGUIDAGE({
    steps,
    P,
    cum,
    sIdx,
    tps,
    i: 0,
    off: 0,
    opt: opt || {},
    total: steps.reduce((a, s) => a + s.sec, 0)
  });
  // GPS devenu muet sans signaler d'erreur : l'âge de la dernière position est revu tant que le guidage dure
  clearInterval(minuterieGuidage);
  minuterieGuidage = setInterval(() => GUIDAGE && !positionSure() && suivreGuidage(), 20e3);
  garderEcranAllume(); // écran verrouillé : plus de GPS, donc ni guidage ni alerte de retour
  oublierAnnonces();
  $('#gOuv').hidden = true;
  $('#guide').classList.add('on');
  $('#banner').classList.remove('on');
  masquerSoleil();
  if (MA_POSITION) suivreGuidage();
  else {
    $('#gTxt').textContent = 'Recherche de votre position…';
    $('#gSub').textContent = '';
    $('#gNext').textContent = '';
  }
}
export function arreterGuidage() {
  changerGUIDAGE(null);
  clearInterval(minuterieGuidage);
  liberEcran();
  taire();
  $('#guide').classList.remove('on', 'off');
  signaler('guidage-fin');
}
// Un trajet à skis reste à skis ; le soir, à pied et en navette. La préférence est gardée, sauf « Plus de descente » :
// chaque nouveau calcul ajouterait un détour à celui déjà fait
/** @type {(G: import('../logique/reseau.js').Reseau, o: import('../etat.js').Guidage['opt']) => import('../logique/itineraire.js').Trajet | null} */
function trajetRecalcule(G, { ski, dst, maxr, gout }) {
  const src = noeudsAPied(G, MA_POSITION, { depart: true }),
    m = minutesSoir(),
    lvl = maxr || REGLAGES.lvl,
    garde = gout && gout !== 'descente' ? gout : 'rapide';
  if (ski) return trajetSansEvites(G, src, dst, m, lvl, { noBus: true });
  return estSoir()
    ? trajetSansEvites(G, src, dst, m, lvl, optionsSoir(G, true, m))
    : trajetChoisi(G, src, dst, m, lvl, { navettes: horairesNavettes(G, m), gout: garde });
}
// Nouveau trajet depuis la position actuelle vers la même arrivée ; true s'il a été trouvé et lancé
/** @type {(g: import('../etat.js').Guidage) => Promise<boolean>} */
async function recalculerGuidage(g) {
  if (!g.opt.dst || g.busy) return false;
  g.busy = true;
  let G,
    R = null;
  try {
    G = await reseauOuNul();
    if (G && positionSure()) R = trajetRecalcule(G, g.opt);
  } finally {
    // même si le calcul plante, le recalcul reste possible à la position suivante
    g.busy = false;
  }
  if (!R || GUIDAGE !== g) return false;
  const S = resumerTrajet(G, R);
  // déjà au point du réseau le plus proche de l'arrivée : rien à suivre, on garde le trajet affiché
  if (!S.steps.length) return false;
  changerDernierTrajet({ G, R, S, dst: g.opt.dst, maxr: g.opt.maxr, ski: g.opt.ski });
  dessinerTrajet(coordonneesTrajet(dernierTrajet));
  intro = 'Nouveau trajet. ';
  demarrerGuidage(S.steps, { ...g.opt, eta: minutesMaintenant() + R.t / 60 });
  avertir('Nouveau trajet calculé');
  return true;
}
/** @type {(s: Etape) => string} */
const consigne = s => {
  if (s.kind === 'l') return (s.up ? 'Prenez ↑ ' : 'Descendez en ') + s.lab.replace(/^descente en /i, '');
  if (s.kind === 'bus') return s.lab;
  if (s.kind === 'w' && s.lab.startsWith('À pied')) return s.lab;
  if (s.lab === 'Rejoindre la piste') return 'Rejoignez la piste';
  if (s.kind === 'w') return 'Suivez le ' + s.lab.toLowerCase();
  return 'Skiez ' + s.lab;
};
// GPS perdu ou trop imprécis : la dernière consigne reste, mais la bande passe au rouge et dit de quand elle date
/** @type {(g: import('../etat.js').Guidage) => void} */
function guidageSansPosition(g) {
  if (g.endT) return; // déjà arrivé
  if (!g.vu) {
    $('#gTxt').textContent = MA_POSITION ? 'GPS trop imprécis, recherche…' : 'Recherche de votre position…';
    return;
  }
  const min = Math.floor((Date.now() - g.vu) / 60e3);
  $('#guide').classList.add('off');
  if (min >= 2) annoncer('gps', 'Position GPS perdue');
  $('#gSub').textContent =
    `⚠ GPS ${MA_POSITION && !positionFiable(MA_POSITION) ? 'trop imprécis' : 'perdu'}${min ? ' depuis ' + min + ' min' : ''} : dernière consigne connue`;
}
const SILENCE = 60; // secondes sans position : au-delà, on a pu avancer d'une remontée
/** Durée prévue jusqu'à un point du segment i, en secondes. @type {(g: import('../etat.js').Guidage, i: number, u: number) => number} */
const tempsPrevu = (g, i, u) => g.tps[i] + (u && u * (g.tps[i + 1] - g.tps[i]));
/** Parmi les passages proches, celui dont l'heure prévue colle le mieux au temps écoulé. @type {(g: import('../etat.js').Guidage, passages: { i: number, u: number }[], silence: number) => number} */
function passageProbable(g, passages, silence) {
  const ecart = (/** @type {{ i: number, u: number }} */ p) =>
    Math.abs(tempsPrevu(g, p.i, p.u) - (g.rendu ?? 0) - silence);
  return passages.reduce((a, p) => (ecart(p) < ecart(a) ? p : a)).i;
}
const BIENTOT = 150; // mètres avant la fin de l'étape où la suivante est annoncée
let intro = ''; // « Nouveau trajet. », dit avec sa première étape
const minuscule = (/** @type {string} */ t) => t[0].toLowerCase() + t.slice(1);
// À la voix : l'étape quand elle commence, puis la suivante juste avant. Une étape courte est dite avec la suivante.
/** @type {(si: number, st: Etape, nx: Etape | undefined, reste: number) => void} */
function direEtape(si, st, nx, reste) {
  reArmer('hors', 'gps');
  const suite = nx ? minuscule(consigne(nx)) : 'c’est l’arrivée',
    texte = intro + consigne(st);
  intro = '';
  if (reste > 2 * BIENTOT) annoncer('etape-' + si, texte);
  else if (annoncer('etape-' + si, `${texte}, puis ${suite}`)) reste = BIENTOT + 1;
  if (reste <= BIENTOT) annoncer('suite-' + si, `Bientôt, ${suite}`);
}
export async function suivreGuidage() {
  const g = GUIDAGE;
  if (!g) return;
  if (!positionSure()) return guidageSansPosition(g);
  const recu = MA_POSITION.t || Date.now(),
    silence = g.vu ? (recu - g.vu) / 1000 : 0;
  g.vu = recu;
  const P = g.P,
    n = P.length / 2;
  // distance au SEGMENT i→i+1 du tracé (et non à ses points : une remontée de 1,5 km n'a que deux points)
  /** @type {(i: number) => { d: number, u: number }} u : part du segment déjà parcourue */
  const surSegment = i => {
      const ax = P[2 * i],
        ay = P[2 * i + 1];
      if (i >= n - 1) return { d: Math.hypot(ax - MA_POSITION.x, ay - MA_POSITION.y), u: 0 };
      const vx = P[2 * i + 2] - ax,
        vy = P[2 * i + 3] - ay,
        l2 = vx * vx + vy * vy,
        u = l2 ? Math.max(0, Math.min(1, ((MA_POSITION.x - ax) * vx + (MA_POSITION.y - ay) * vy) / l2)) : 0;
      return { d: Math.hypot(ax + u * vx - MA_POSITION.x, ay + u * vy - MA_POSITION.y), u };
    },
    D = (/** @type {number} */ i) => surSegment(i).d,
    tol = (70 + Math.min(60, MA_POSITION.acc)) / 10;
  // Fenêtre devant soi ; on retient le PREMIER point aussi proche que le meilleur (à 30 m près) :
  // sur une journée en boucle, le trajet repasse au même endroit et il ne faut pas sauter au passage suivant.
  let bd = 1e9;
  const a = Math.max(0, g.i - 30),
    b = g.off > 1 ? n : Math.min(n, g.i + 400);
  for (let i = a; i < b; i++) bd = Math.min(bd, D(i));
  let best = g.i;
  for (let i = a; i < b; i++)
    if (D(i) <= bd + 3) {
      best = i;
      break;
    }
  // Après une coupure du GPS, le trajet a pu repasser au même endroit : on choisit d'après le temps écoulé. Sinon, arrivé
  // au bout, on restait guidé vers le premier passage.
  if (silence > SILENCE && bd <= tol) {
    const passages = [];
    for (let i = best; i < b; i++) {
      const s = surSegment(i);
      if (s.d <= bd + 3) passages.push({ i, u: s.u });
    }
    best = passageProbable(g, passages, silence);
  }
  // Perdu depuis plusieurs positions : on se recale sur tout le trajet, même en arrière.
  if (bd > tol && g.off >= 2) {
    let b2 = 1e9,
      i2 = -1;
    for (let i = 0; i < n; i++) {
      const d = D(i);
      if (d < b2) {
        b2 = d;
        i2 = i;
      }
    }
    if (b2 <= tol) {
      bd = b2;
      best = i2;
      for (let i = 0; i < n; i++)
        if (D(i) <= b2 + 3) {
          best = i;
          break;
        }
      g.i = best;
    }
  }
  const dm = bd * 10;
  if (bd > tol) {
    g.off++;
  } else {
    g.off = 0;
    g.i = Math.max(g.i, best);
  }
  if (g.off >= 1) {
    $('#guide').classList.add('off');
    if (g.off < 2) {
      $('#gTxt').textContent = `Hors trajet (${Math.round(dm)} m)`;
      $('#gSub').textContent = 'Rejoignez le trait orange';
      return;
    }
    if (g.opt.dst && !g.busy) {
      $('#gTxt').textContent = 'Hors trajet · recalcul…';
      if (await recalculerGuidage(g)) return;
    }
    // de retour sur le trajet, l'étape sera redite
    if (annoncer('hors', 'Vous êtes hors du trajet. Rejoignez le trait orange.')) reArmer('etape-' + g.sIdx[g.i]);
    $('#gTxt').textContent = `Hors trajet (${Math.round(dm)} m)`;
    $('#gSub').textContent = 'Rejoignez le trait orange';
    return;
  }
  $('#guide').classList.remove('off');
  const si = g.sIdx[g.i],
    st = g.steps[si];
  let endI = g.i;
  while (endI < n - 1 && g.sIdx[endI + 1] === si) endI++;
  // distance faite depuis le début du trajet, au milieu d'un segment compris (une remontée n'en a qu'un)
  const u = g.i < n - 1 ? surSegment(g.i).u : 0,
    fait = g.cum[g.i] + (u && u * (g.cum[g.i + 1] - g.cum[g.i])),
    rem = Math.max(0, g.cum[endI] - fait),
    toEnd = g.cum[n - 1] - fait,
    bout = Math.hypot(P[2 * n - 2] - MA_POSITION.x, P[2 * n - 1] - MA_POSITION.y) * 10;
  g.rendu = tempsPrevu(g, g.i, u);
  // en distance, pas en nombre de points : une remontée de 2 km n'en a que deux
  if (
    toEnd < 40 ||
    (fait >= g.cum[n - 1] * 0.7 && bout < 50) ||
    (toEnd < 100 && bout < 20) // fin en épingle, à côté du tracé précédent
  ) {
    annoncer('arrivee', 'Arrivée. Vous y êtes.');
    $('#gTxt').textContent = 'Vous êtes arrivé';
    $('#gSub').textContent = '';
    $('#gNext').textContent = '';
    // une seule fois, et seulement pour ce guidage : un guidage relancé entre-temps n'est pas arrêté
    if (!g.endT) {
      g.endT = setTimeout(() => {
        if (GUIDAGE === g) arreterGuidage();
      }, 6000);
      signaler('guidage-arrive', g.opt);
    }
    return;
  }
  const remSec =
    g.steps.slice(si + 1).reduce((a, s) => a + s.sec, 0) + st.sec * Math.min(1, rem / Math.max(1, st.L || rem || 1));
  // pastille de l'étape : initiale de la couleur pour une piste, « Bus », ou flèche de la remontée
  let fond = 'var(--head)',
    ico = st.up ? '↑' : '↓';
  if (st.kind === 'p') [fond, ico] = [CSS_COULEUR[st.c], NOM_COULEUR[st.c][0]];
  else if (st.kind === 'bus') [fond, ico] = ['#6d8b74', 'Bus'];
  else if (st.kind === 'w') [fond, ico] = ['#6d8b74', '⟶'];
  $('#gIco').style.background = fond;
  $('#gIco').textContent = ico;
  $('#gTxt').textContent = consigne(st);
  $('#gSub').textContent =
    `${rem < 1000 ? Math.round(rem / 10) * 10 + ' m' : distanceTexte(rem)} sur cette étape · arrivée vers ${heureTexte(minutesMaintenant() + remSec / 60)}`;
  const nx = g.steps[si + 1];
  direEtape(si, st, nx, rem);
  $('#gNext').textContent = nx ? 'Ensuite : ' + consigne(nx) : 'Ensuite : arrivée';
  if ($('#vMap').classList.contains('on') && Date.now() - carteBougee > 15000)
    suivreSurCarte(MA_POSITION.x, MA_POSITION.y);
}
ecouter('position', () => GUIDAGE && suivreGuidage());
/* Une remontée du trajet ferme pendant le guidage (état reçu ou signalé) : bande rouge « Tovière fermée ·
 * Nouveau trajet ». Pas de recalcul automatique en pleine descente : le skieur choisit le moment. */
function verifierOuverturesGuidage() {
  const g = GUIDAGE;
  if (!g) return;
  const fermee = g.steps.slice(g.sIdx[g.i] || 0).find(s => s.kind === 'l' && s.id && estFermee(s.id));
  $('#gOuv').hidden = !fermee;
  if (!fermee) return;
  $('#gOuvT').textContent = '⛔ ' + fermee.lab.replace(/^descente en /i, '') + ' fermée';
  if (navigator.vibrate) navigator.vibrate(200);
  annoncer(
    'fermee-' + fermee.id,
    fermee.lab.replace(/^descente en /i, '') + ' est fermée. Arrêtez-vous pour changer de trajet.'
  );
}
ecouter('ouvertures', verifierOuverturesGuidage);
ecouter('gps-arret', arreterGuidage);
// Guidage : boutons d'arrêt et d'ouverture (posés une fois par initialiserGuidage(), appelée par js/main.js)
export function initialiserGuidage() {
  $('#gX').onclick = arreterGuidage;
  $('#gOuvB').onclick = async () => {
    const g = GUIDAGE;
    if (!g) return;
    $('#gOuvB').disabled = true;
    try {
      if (!positionSure()) avertir('GPS perdu ou trop imprécis : nouveau trajet impossible pour le moment');
      else if (!(await recalculerGuidage(g))) avertir("Pas d'autre trajet trouvé : voir l'écran Aujourd'hui");
    } finally {
      $('#gOuvB').disabled = false;
    }
  };
}
