// @ts-check
/*
 * Alerte de retour : prévient quand il est temps de rentrer (son, vibration, bandeau).
 */
import { ecouter, signaler } from '../base/evenements.js';
import { $, dureeTexte, GPS_DISPONIBLE } from '../base/outils.js';
import { aujourdhui, minutesMaintenant } from '../base/temps.js';
import { afficherEcran } from '../ecrans/navigation.js';
import { CARTE_HAUTEUR, CARTE_LARGEUR, CARTE_X, CARTE_Y, DERNIERE_PRECISE, MA_POSITION, REGLAGES } from '../etat.js';
import { positionFiable } from '../logique/gps.js';
import { noeudsAPied } from '../logique/marche.js';
import { agePosition, pastilleRetour, POSITION_PERIMEE, texteSansRetour } from '../logique/retour.js';
import { dernierDepart, niveauRetour, noeudsDuLieu, reseauOuNul } from '../trajet/calcul.js';
import { changerDepart, lieuxEnPlus, remplirLieux } from '../trajet/lieux.js';
import { retourDeNuit } from '../trajet/navettes.js';
import { suiviGps } from './suivi.js';
/* ================= Alerte retour automatique ================= */
let derniereVerifRetour = 0;
/** @type {Record<string, 1>} */
const alertesDonnees = {};
/** @type {(force?: boolean) => Promise<void>} */
export async function verifierRetour(force) {
  if (!GPS_DISPONIBLE) return;
  const now = minutesMaintenant();
  if (!force && Date.now() - derniereVerifRetour < 55000) return;
  const p = $('#retPill'),
    // GPS allumé mais qui ne capte plus, ou trop imprécis : on continue depuis la dernière position précise, datée
    precise = positionFiable(MA_POSITION),
    pos = precise ? MA_POSITION : suiviGps !== null || MA_POSITION ? DERNIERE_PRECISE : null,
    age = pos ? Math.max(0, (Date.now() - pos.t) / 60000) || 0 : 0;
  if (!pos && MA_POSITION && now >= 11 * 60 && now <= 19 * 60) {
    p.textContent = 'Retour : GPS trop imprécis pour calculer l’heure limite';
    p.className = 'retpill warn';
    p.hidden = false;
    return;
  }
  if (
    !pos ||
    age > POSITION_PERIMEE ||
    now < 11 * 60 ||
    now > 19 * 60 ||
    pos.x < CARTE_X ||
    pos.x > CARTE_X + CARTE_LARGEUR ||
    pos.y < CARTE_Y ||
    pos.y > CARTE_Y + CARTE_HAUTEUR
  ) {
    p.hidden = true;
    return;
  }
  derniereVerifRetour = Date.now();
  /** @type {(texte: string, classe: string) => void} */
  const afficher = (texte, classe) => {
    p.textContent = texte;
    p.className = 'retpill ' + classe;
    p.hidden = false;
  };
  const G = await reseauOuNul();
  // GPS arrêté pendant le chargement du réseau
  if (!G || (!MA_POSITION && suiviGps === null)) return;
  const src = noeudsAPied(G, pos, { depart: true }),
    dst = noeudsDuLieu(G, 'home:');
  if (dst.some(d => !dst.marche?.has(d) && Math.hypot(G.X[2 * d] - pos.x, G.X[2 * d + 1] - pos.y) < 30)) {
    p.hidden = true;
    return;
  }
  // au village, les navettes du soir ramènent encore : ni heure limite, ni alerte
  if (retourDeNuit(G, src, dst)) {
    afficher('Retour : navettes, le soir aussi', '');
    return;
  }
  const D = dernierDepart(G, src, dst, REGLAGES.lvl);
  if (!D) {
    // avant : pastille cachée, justement quand on est coincé
    const niveau = Math.min(...src.map(n => niveauRetour(G, n)));
    afficher(texteSansRetour(niveau > REGLAGES.lvl ? niveau : 4), 'late');
    return;
  }
  const { texte, classe, reste, limite } = pastilleRetour(D, now, age);
  afficher(texte, classe);
  // une seule alerte même si l'appli est ouverte tard (à 10 min, les seuils 30 et 15 min sont passés tous les deux)
  /** @type {(th: number) => string} */
  const cleAlerte = th => [aujourdhui(), limite, th].join('|'),
    due = [30, 15].filter(th => reste !== null && reste <= th && !alertesDonnees[cleAlerte(th)]);
  if (due.length) {
    due.forEach(th => (alertesDonnees[cleAlerte(th)] = 1));
    alerteRetour(reste, texte);
  }
}
/* Alerte qui reste à l'écran jusqu'à « Compris » (un message de 3 s passe inaperçu sur les pistes),
 * avec un bip et une vibration quand le téléphone le permet. Limite d'une page web : l'appli doit être
 * ouverte, GPS allumé. iPhone : pas de vibration, et le bip se tait si le téléphone est en silencieux. */
/** @type {(left: number, txt: string) => void} */
export function alerteRetour(left, txt) {
  $('#retAT').textContent = `Plus que ${left} min pour repartir vers la maison`;
  $('#retAS').textContent = txt;
  $('#retAlert').hidden = false;
  signaler('alerte-retour');
  try {
    navigator.vibrate && navigator.vibrate([300, 150, 300]);
  } catch (e) {}
  bip();
}
// Le son n'est permis qu'après un geste de l'utilisateur : on prépare l'audio au premier appui. Une fois permis, il peut
// être mis en pause et relancé sans geste : laissé en marche, il usait la batterie toute la journée pour rien.
/** @type {AudioContext | null} */
let AUDIO = null;
/** @type {ReturnType<typeof setTimeout> | undefined} */
let minuteriePauseSon;
function pauseSon() {
  clearTimeout(minuteriePauseSon);
  minuteriePauseSon = setTimeout(() => AUDIO && AUDIO.state === 'running' && AUDIO.suspend().catch(() => {}), 3000);
}
document.addEventListener(
  'pointerdown',
  () => {
    try {
      if (!AUDIO && (window.AudioContext || /** @type {any} */ (window).webkitAudioContext))
        AUDIO = new (window.AudioContext || /** @type {any} */ (window).webkitAudioContext)();
      if (AUDIO && AUDIO.state !== 'running') AUDIO.resume().catch(() => {});
      pauseSon();
    } catch (e) {}
  },
  { capture: true }
);
async function bip() {
  try {
    if (!AUDIO) return;
    clearTimeout(minuteriePauseSon);
    if (AUDIO.state !== 'running') await AUDIO.resume();
    pauseSon();
    const t = AUDIO.currentTime;
    [0, 0.35, 0.7].forEach(d => {
      const o = AUDIO.createOscillator(),
        g = AUDIO.createGain();
      o.frequency.value = 880;
      g.gain.setValueAtTime(0.0001, t + d);
      g.gain.exponentialRampToValueAtTime(0.4, t + d + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.25);
      o.connect(g).connect(AUDIO.destination);
      o.start(t + d);
      o.stop(t + d + 0.3);
    });
  } catch (e) {}
}
// sans argument : une position reçue n'oblige pas à recalculer (une fois par minute suffit)
// minuterie : ne tourne que tant que le GPS donne des positions (sans GPS, il n'y a rien à revoir)
let minuterieRetour = 0;
ecouter('position', () => {
  verifierRetour();
  if (!minuterieRetour) minuterieRetour = setInterval(() => verifierRetour(), 60000);
});
ecouter('gps-arret', () => {
  clearInterval(minuterieRetour);
  minuterieRetour = 0;
  $('#retPill').hidden = true;
});
// Formulaire « Aller à… » rempli pour rentrer. Position perdue ou trop imprécise : le trajet part de la dernière
// position précise connue, au lieu d'attendre le GPS (aussi pour « Créer le trajet retour », aujourdhui/ecran.js).
/** @type {(depart: number) => void} */
export function preparerRetour(depart) {
  const age = DERNIERE_PRECISE && agePosition(DERNIERE_PRECISE, Date.now()),
    perdue = !positionFiable(MA_POSITION) && age && !age.perimee && DERNIERE_PRECISE,
    ilYA = age && age.vieille ? ` (il y a ${dureeTexte(age.minutes * 60)})` : '';
  lieuxEnPlus.from = perdue ? ['xy:' + perdue.x + ',' + perdue.y, 'Dernière position connue' + ilYA] : null;
  remplirLieux();
  $('#rFrom').value = perdue ? lieuxEnPlus.from[0] : 'gps:';
  $('#rTo').value = 'home:';
  changerDepart(depart);
}
// Alerte de retour : boutons de l'alerte et de la pastille (posés une fois par initialiserAlerteRetour(), appelée par js/main.js)
export function initialiserAlerteRetour() {
  $('#retAOk').onclick = () => ($('#retAlert').hidden = true);
  $('#retAGo').onclick = () => {
    $('#retAlert').hidden = true;
    $('#retPill').onclick();
  };
  $('#retPill').onclick = () => {
    preparerRetour(minutesMaintenant());
    afficherEcran('vToday');
    signaler('calculer-trajet');
  };
}
