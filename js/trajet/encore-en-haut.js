// @ts-check
/*
 * Remontées fermées et skieur encore en montagne : le village où descendre d'abord, ou les secours si aucune piste n'y
 * mène. Avant, l'appli conseillait seulement un taxi à quelqu'un qui était encore sur une piste.
 */
import { CHEMINS } from '../base/chemins.js';
import { signaler } from '../base/evenements.js';
import { $, brut, distanceTexte, dureeTexte, html } from '../base/outils.js';
import { VILLAGES } from '../base/plan-officiel.js';
import { afficherEcran } from '../ecrans/navigation.js';
import { MA_POSITION, REGLAGES } from '../etat.js';
import { noeudsAPied } from '../logique/marche.js';
import { noeudProche } from '../logique/reseau.js';
import { durees, noeudsDuLieu } from './calcul.js';
import { minutesSoir, optionsSoir } from './horaires.js';
import { NIVEAU_SINGULIER } from './navettes.js';
/** @typedef {import('../logique/reseau.js').Reseau} Reseau */
// plus bas que cela au-dessus du village le plus proche, on y est presque : pas d'alerte
const EN_MONTAGNE = 100,
  VILLAGE_PROCHE = 150; // 1,5 km : le Manchet n'est que 90 m plus haut que Val d'Isère, mais à 2,7 km
const CHEMIN_PROCHE = 30; // 300 m
// les regroupements (« Val d'Isère ou La Daille ») et le centre aquasportif ne sont pas des lieux où descendre
const OU_DESCENDRE = VILLAGES.filter(([id]) => id !== 'valdaille' && id !== 'aqua');
/**
 * Village le plus vite rejoint sans remontée. sec : durée, Infinity si aucun ; niveau : celui des pistes à prendre.
 * @type {(G: Reseau, P: { x: number, y: number }) => { id: string, nom: string, sec: number, niveau: number } | null}
 */
function villageOuDescendre(G, P) {
  const altitude = G.Z[noeudProche(G, P.x, P.y)],
    arrivees = OU_DESCENDRE.map(([id, nom]) => ({ id, nom, noeuds: noeudsDuLieu(G, 'v:' + id) })).filter(
      v => v.noeuds.length
    ),
    distance = (/** @type {number} */ n) => Math.hypot(G.X[2 * n] - P.x, G.X[2 * n + 1] - P.y),
    bas = arrivees.flatMap(v => v.noeuds).reduce((a, b) => (distance(b) < distance(a) ? b : a));
  if (altitude - G.Z[bas] < EN_MONTAGNE && distance(bas) < VILLAGE_PROCHE) return null;
  const src = noeudsAPied(G, P, { depart: true }),
    m = minutesSoir();
  for (let niveau = REGLAGES.lvl; niveau <= 3; niveau++) {
    const t = durees(G, src, m, niveau, optionsSoir(G, true, m)),
      [v] = arrivees
        .map(({ id, nom, noeuds }) => ({
          id,
          nom,
          niveau,
          sec: Math.min(...noeuds.map(n => t[n] + (noeuds.marche?.get(n) ?? 0)))
        }))
        .sort((a, b) => a.sec - b.sec);
    if (isFinite(v.sec)) return v;
  }
  return { id: '', nom: '', sec: Infinity, niveau: 0 };
}
// « au Fornet », « aux Brévières », « à Val Claret »
const versVillage = (/** @type {string} */ nom) =>
  /^Les? /.test(nom) ? nom.replace(/^Les /, 'aux ').replace(/^Le /, 'au ') : 'à ' + nom;
/** Chemin piéton d'hiver sous la main : longueur jusqu'à l'arrêt de navette (m), null s'il est loin. @type {(P: { x: number, y: number }) => number | null} */
function cheminDuManchet(P) {
  const s = CHEMINS.find(c => c.id === 'c:manchet')?.s[0] ?? [];
  let reste = 0,
    /** @type {number | null} */
    trouve = null,
    mieux = CHEMIN_PROCHE;
  for (let i = 0; i < s.length; i += 2) {
    if (i) reste += Math.hypot(s[i] - s[i - 2], s[i + 1] - s[i - 1]);
    const d = Math.hypot(s[i] - P.x, s[i + 1] - P.y);
    if (d < mieux) [mieux, trouve] = [d, (reste + d) * 10];
  }
  return trouve;
}
/** Conseil à afficher, '' si l'on n'est pas en montagne. @type {(G: Reseau) => any} */
export function encoreEnHautHTML(G) {
  const v = MA_POSITION && villageOuDescendre(G, MA_POSITION);
  if (!v) return '';
  const sos = brut('<button type="button" class="btn" data-enhaut="sos">Ouvrir SOS</button>');
  const aPied = isFinite(v.sec) ? null : cheminDuManchet(MA_POSITION);
  if (aPied !== null)
    return html`<div class="warn" role="alert">
      <b>Aucune piste ne descend d’ici.</b> Le chemin piéton du Manchet suit la vallée jusqu’à l’arrêt de navette Le
      Manchet : ${distanceTexte(aPied)}, environ ${dureeTexte(aPied / 1.2)} à pied. Froid, nuit ou fatigue : appelez le
      secours des pistes.
      <div class="row mt8">
        <button type="button" class="btn acc" data-act="show" data-id="c:manchet">Voir le chemin</button>${sos}
      </div>
    </div>`;
  if (!isFinite(v.sec))
    return html`<div class="warn" role="alert">
      <b>Vous êtes encore en montagne.</b> L’appli ne trouve pas de descente jusqu’à un village à cette heure. Prévenez
      le secours des pistes.
      <div class="row mt8">${sos}</div>
    </div>`;
  return html`<div class="warn" role="alert">
    <b>Descendez d’abord ${versVillage(v.nom)}</b> : environ ${dureeTexte(v.sec)}, sans
    remontée${v.niveau > REGLAGES.lvl ? html`, <b>en passant par une ${NIVEAU_SINGULIER[v.niveau]}</b>` : ''}. Les
    pistes ferment : en cas de doute, appelez le secours des pistes.
    <div class="row mt8">
      <button type="button" class="btn acc" data-enhaut="${v.id}" data-niveau="${v.niveau}">Voir la descente</button
      >${sos}
    </div>
  </div>`;
}
document.addEventListener('click', e => {
  const b = /** @type {any} */ (e.target).closest?.('[data-enhaut]');
  if (!b) return;
  if (b.dataset.enhaut === 'sos') return void $('#sosBtn').click();
  afficherEcran('vToday');
  $('#rFrom').value = 'gps:';
  $('#rTo').value = 'v:' + b.dataset.enhaut;
  signaler('calculer-trajet', { soir: true, niveau: Number(b.dataset.niveau) });
});
