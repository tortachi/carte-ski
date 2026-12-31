// @ts-check
/*
 * Écran SOS : position à donner aux secours, piste et remontée les plus proches.
 */
import { NOM_COULEUR } from '../base/constantes.js';
import { ecouter } from '../base/evenements.js';
import { $, brut, distanceTexte, dureeTexte, EST_IOS, GPS_DISPONIBLE, html, partager } from '../base/outils.js';
import { pisteLaPlusProche, remonteeLaPlusProche } from '../carte/geometrie.js';
import { altitudeEn, ALTITUDES, altitudes, deprojeter, X_EST, X_OUEST, Z_NORD, Z_SUD } from '../carte/relief.js';
import { DERNIERE_POSITION, MA_POSITION, POINTS } from '../etat.js';
import { AIDE_GPS, changerGPS_REFUSE, GPS_REFUSE, gpsPourSecours } from '../gps/suivi.js';
import { quandEcran } from './navigation.js';

const DAE_PRES = 500; // mètres : au-delà, aller chercher un défibrillateur ferait perdre trop de temps
const AGE_ANCIEN = 2; // minutes : au-delà, l'âge de la position est écrit, à l'écran et dans le SMS
const LOIN = 3000; // mètres de la piste la plus proche
/** v : degrés ; p, n : lettre si positif, si négatif. @type {(v: number, p: string, n: string) => string} */
const degresMinutes = (v, p, n) => {
  const a = Math.abs(v),
    d = Math.floor(a),
    m = Math.floor((a - d) * 60),
    s = ((a - d) * 60 - m) * 60;
  return `${d}°${String(m).padStart(2, '0')}′${s.toFixed(1).padStart(4, '0')}″ ${v >= 0 ? p : n}`;
};
/** Numéro de balise lu par le skieur : il part dans le SMS. @type {() => string} */
const balise = () => $('#sosBalise').value.trim().slice(0, 12);
/** Remet le SMS à jour (balise saisie). @type {(() => void) | null} */
let refaireSms = null;
let positionPerdue = true, // ce que montre l'écran : dernière position connue (ou aucune), ou position actuelle
  ancienneAffichee = false; // l'âge de la position est écrit à l'écran et dans le SMS
/** @typedef {import('../etat.js').Position} Position */
/** @type {Position | null} */
let positionAffichee = null;
/** Remet l'âge à jour sans toucher aux boutons. @type {(() => void) | null} */
let ecrireAge = null;
/** @type {(p: Position) => number} */
const minutesDepuis = p => Math.floor((Date.now() - p.t) / 60000);
/** @type {(p: Position) => boolean} */
const estAncienne = p => !MA_POSITION || minutesDepuis(p) >= AGE_ANCIEN;
// Position reçue nettement meilleure que celle affichée (deux fois plus précise), ou assez loin d'elle pour qu'elle soit
// fausse. Au démarrage, le GPS donne souvent un premier point à des centaines de mètres : il partait dans le SMS.
const PRECISION_SUFFISANTE = 15, // mètres
  DEPLACEMENT = 100;
/** @type {(p: Position) => number} */
const rayon = p => (Number.isFinite(p.acc) ? p.acc : Infinity);
/** @type {(p: Position | null) => boolean} */
function positionMeilleure(p) {
  const a = positionAffichee;
  if (!p || !a) return !!p;
  if (rayon(a) > PRECISION_SUFFISANTE && rayon(p) <= rayon(a) / 2 && Number.isFinite(rayon(p))) return true;
  return Math.hypot(p.x - a.x, p.y - a.y) * 10 > DEPLACEMENT + rayon(p);
}
let minuterieAttente = 0;
export async function afficherSos() {
  const o = $('#sosPos');
  if (!GPS_DISPONIBLE) {
    o.innerHTML = brut(
      "<p>La position GPS n'est pas disponible ici (ouvrez la carte depuis son adresse en https ou depuis l'icône installée). Donnez aux secours le nom de la piste et le numéro de la balise la plus proche.</p>"
    );
    return;
  }
  // GPS qui ne capte plus : la dernière position connue, avec son âge, vaut mieux que rien pour les secours
  const pos = MA_POSITION || DERNIERE_POSITION,
    perdue = !MA_POSITION;
  positionPerdue = perdue;
  positionAffichee = pos;
  ecrireAge = refaireSms = null;
  if (!pos && GPS_REFUSE) {
    o.innerHTML = html`<p>
        La localisation est refusée pour ce site. Donnez aux secours le nom de la piste et le numéro de la balise la
        plus proche, ou autorisez la position (${AIDE_GPS}) puis touchez Réessayer.
      </p>
      <button class="btn ghost" id="sosRetry">Réessayer</button>`;
    $('#sosRetry').onclick = () => {
      changerGPS_REFUSE(false);
      afficherSos();
    };
    return;
  }
  if (!GPS_REFUSE) gpsPourSecours(); // l'allume, ou lui redemande la haute précision
  if (!pos) {
    // une seule fois : relancé toutes les 4 s, il ferait répéter la phrase aux lecteurs d'écran
    if (!$('#sosAttente'))
      o.innerHTML = html`<p id="sosAttente">
          Recherche de votre position… <b>N'attendez pas pour appeler</b> : donnez le nom de la piste et le numéro de la
          balise la plus proche.
        </p>
        <p class="small">Position en cours : elle apparaîtra ici dès qu'elle est trouvée.</p>`;
    clearTimeout(minuterieAttente); // une seule attente à la fois, même si l'écran est rouvert
    minuterieAttente = setTimeout(() => {
      if ($('#vSos').classList.contains('on')) afficherSos();
    }, 4000);
    return;
  }
  // la position ne doit pas attendre l'altitude : relief absent ou trop long à lire, on s'en passe
  await Promise.race([altitudes().catch(() => {}), new Promise(r => setTimeout(r, 1500))]);
  const [lo, la] = deprojeter(pos.x, pos.y);
  const np = pisteLaPlusProche(pos.x, pos.y),
    nl = remonteeLaPlusProche(pos.x, pos.y);
  // loin des pistes (trajet en voiture, autre station) : ni piste, ni remontée, ni nom du domaine, qui tromperaient
  // les secours ; hors du cadre du relief, pas d'altitude non plus
  const horsDomaine = !(np.d < LOIN),
    relief = ALTITUDES && pos.x > X_OUEST && pos.x < X_EST && pos.y > Z_NORD && pos.y < Z_SUD;
  const z = relief ? Math.round(altitudeEn(pos.x, pos.y)) : null;
  const precision = pos.acc === null || !Number.isFinite(pos.acc) ? 'précision inconnue' : `±${Math.round(pos.acc)} m`;
  const proche = (/** @type {(o: import('../etat.js').Element) => boolean} */ garder) =>
    POINTS.filter(garder)
      .map(o => ({ o, d: Math.hypot(o.x - pos.x, o.y - pos.y) * 10 }))
      .sort((a, b) => a.d - b.d)[0];
  const ps = proche(o => o.t === 'serv' && o.sv.includes('sec'));
  // en bas des pistes : pharmacie ou médecin le plus proche
  const soin = proche(o => o.t === 'sante');
  // liste incomplète (OpenStreetMap) : seulement s'il est tout près
  const dae = proche(o => o.t === 'dae'),
    daePres = dae && dae.d < DAE_PRES ? dae : null;
  // position ancienne (GPS qui ne capte plus, sous un abri, en forêt…) : on le dit, aux secours aussi
  const old = perdue || estAncienne(pos),
    releve = () => {
      const age = minutesDepuis(pos),
        ilYA = age >= 1 ? 'il y a ' + dureeTexte(age * 60) : "il y a moins d'une minute";
      return (perdue ? 'Dernière position connue, relevée ' : 'Position relevée ') + ilYA;
    };
  const qualiteGpsFaible = !Number.isFinite(pos.acc) || pos.acc < 0 || pos.acc > 500;
  const pz =
    np.p && np.d < 150
      ? `${np.p.n || 'piste ' + NOM_COULEUR[np.p.c].toLowerCase() + ' sans nom'} (${NOM_COULEUR[np.p.c].toLowerCase()}) à ${Math.round(np.d)} m`
      : 'hors piste';
  const msg = () =>
    `URGENCE${horsDomaine ? '' : ' ski'}. ${old ? releve() : 'Position'} : ${la.toFixed(5)}, ${lo.toFixed(5)} (${precision})${z === null ? '' : `, altitude ≈ ${z} m`}. ${horsDomaine ? '' : `Près de : ${pz}${nl.l ? ', remontée ' + nl.l.n + ' à ' + distanceTexte(nl.d) : ''}. Domaine Tignes – Val d'Isère. `}${balise() ? `Balise de piste n° ${balise()}. ` : ''}https://maps.apple.com/?ll=${la.toFixed(5)},${lo.toFixed(5)}`;
  const lienSms = () =>
    `sms:${EST_IOS || /Macintosh/.test(navigator.userAgent) ? '&' : '?'}body=${encodeURIComponent(msg())}`;
  o.innerHTML = html`${old ? html`<div class="warn"><b id="sosAge">${releve()}</b> : le GPS ne capte plus. Vous avez bougé depuis ? Dites-le aux secours. Mettez-vous à découvert si possible, puis touchez Actualiser.</div>` : ''}
    <p class="fs18 my4">
      <b>${la.toFixed(5)}, ${lo.toFixed(5)}</b><br /><span class="small"
        >${degresMinutes(la, 'N', 'S')} · ${degresMinutes(lo, 'E', 'O')} · ${precision}</span
      >
    </p>
    <p>
      ${z === null ? '' : html`Altitude ≈ <b>${z} m</b><br />`}${horsDomaine ? html`Vous êtes <b>hors du domaine Tignes – Val d'Isère</b> : appelez le 112.` : html`Piste : <b>${pz}</b>${nl.l ? html`<br />Remontée la plus proche : <b>${nl.l.n}</b> à ${distanceTexte(nl.d)}` : ''}${ps ? html`<br />Poste de secours le plus proche : <b>${ps.o.n}</b> à ${distanceTexte(ps.d)}` : ''}${soin ? html`<br />Au village, soins les plus proches : <b>${soin.o.n}</b> à ${distanceTexte(soin.d)}` : ''}${daePres ? html`<br />Défibrillateur connu : <b>${daePres.o.n}</b> à ${distanceTexte(daePres.d)}. ${daePres.o.nt}` : ''}`}
    </p>
    ${qualiteGpsFaible ? html`<div class="warn">Position GPS imprécise. ${horsDomaine ? 'Décrivez aussi le lieu.' : 'Donnez aussi le nom de la piste et le numéro de la balise.'}</div>` : ''}
    <div class="row">
      <a class="ibtn nodeco btn acc" id="sosSms" href="${lienSms()}">Envoyer par SMS</a
      ><button class="btn ghost" id="sosShare">Partager</button
      ><button class="btn ghost" id="sosRef">Actualiser</button>
    </div>
    <p class="small">Cette appli ne remplace ni les secours ni les consignes des pisteurs.</p>
    ${horsDomaine ? '' : html`<p class="small">Regardez aussi le numéro sur la balise de piste la plus proche : c'est ce que les secours demandent en premier.</p>`}`;
  ancienneAffichee = old;
  refaireSms = () => $('#sosSms').setAttribute('href', lienSms());
  ecrireAge = () => {
    if (!old) return;
    const t = releve();
    if ($('#sosAge').textContent === t) return;
    $('#sosAge').textContent = t;
    $('#sosSms').setAttribute('href', lienSms());
  };
  $('#sosShare').onclick = () => partager({ text: msg() }, 'Message copié');
  $('#sosRef').onclick = afficherSos;
}
quandEcran('vSos', afficherSos);
export const numeroBaliseChange = () => refaireSms?.();
// L'âge de la position avance tant que l'écran reste ouvert : avant, le SMS disait encore « il y a moins d'une minute »
// longtemps après la perte du GPS.
function suivreAge() {
  if (!$('#vSos').classList.contains('on') || !ecrireAge) return;
  if (ancienneAffichee !== estAncienne(MA_POSITION || positionAffichee)) afficherSos();
  else ecrireAge();
}
setInterval(suivreAge, 10e3);
document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && suivreAge());
// écran SOS ouvert : redessiné quand la position se perd, revient ou s'améliore nettement, pas à chaque position reçue
// (les boutons changeraient sous le doigt)
ecouter('position', () => {
  if (!$('#vSos').classList.contains('on')) return;
  if (positionPerdue !== !MA_POSITION || positionMeilleure(MA_POSITION)) afficherSos();
  else suivreAge();
});
