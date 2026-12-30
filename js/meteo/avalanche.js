// @ts-check
/*
 * Risque d'avalanche du jour : lit le fichier que le dépôt carte-rando publie d'après Météo-France, le garde pour
 * le hors ligne, et dessine la carte d'« Aujourd'hui » et la ligne de l'écran SOS.
 */
import { carteJour } from '../aujourdhui/cartes.js';
import { URL_BULLETINS } from '../base/constantes.js';
import { noterErreur } from '../base/erreurs.js';
import { signaler } from '../base/evenements.js';
import { $, EN_LIGNE_HTTPS, html } from '../base/outils.js';
import { ecrire, lire } from '../base/stockage.js';
import { aujourdhui, DECALAGE_ESSAI, FUSEAU } from '../base/temps.js';
import { quandEcran } from '../ecrans/navigation.js';
import { direRisque, lireBulletins, NIVEAUX, risquesDuJour } from '../logique/avalanche.js';

const CLE = 'tvi3.bera',
  DELAI = 8000,
  // le fichier est refait toutes les heures
  INTERVALLE = 30 * 60e3,
  TAILLE_MAX = 200e3;
let derniereLecture = 0;

export async function telechargerAvalanche() {
  if (!EN_LIGNE_HTTPS || DECALAGE_ESSAI || navigator.onLine === false) return;
  if (Date.now() - derniereLecture < INTERVALLE) return;
  derniereLecture = Date.now();
  let texte;
  try {
    const r = await fetch(URL_BULLETINS, {
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      redirect: 'error',
      signal: AbortSignal.timeout(DELAI)
    });
    if (!r.ok) throw new Error(String(r.status));
    texte = await r.text();
  } catch (e) {
    derniereLecture = 0; // pas de réseau : nouvel essai au prochain retour
    return;
  }
  try {
    const lus = texte.length < TAILLE_MAX ? lireBulletins(JSON.parse(texte)) : null;
    if (!lus) throw new Error('format');
    ecrire(CLE, lus);
    signaler('aujourdhui');
    afficherSos();
  } catch (e) {
    noterErreur("Bulletin d'avalanche refusé : fichier illisible", 'avalanche', true, 'météo');
  }
}

/** En mode essai, rien : le bulletin d'un autre jour n'existe pas. */
const risques = () => (DECALAGE_ESSAI ? [] : risquesDuJour(lire(CLE, null), Date.now(), aujourdhui()));
/** @type {(t: number) => string} */
const quand = t =>
  new Date(t).toLocaleString('fr-FR', {
    timeZone: FUSEAU,
    day: 'numeric',
    month: 'long',
    hour: '2-digit',
    minute: '2-digit'
  });

export function carteAvalanche() {
  const [ici, ...voisins] = risques();
  if (!ici || ici.n !== 'Haute-Tarentaise') return '';
  const b = ici.bulletin;
  return carteJour(
    `Avalanche : ${ici.risque} sur 5, ${NIVEAUX[ici.risque]}${b ? '' : ' (tendance)'}`,
    html`<p><b>Hors-piste seulement</b> : les pistes balisées ouvertes sont sécurisées par les pisteurs.</p>
      ${
        b
          ? html`<p>Haute-Tarentaise : ${direRisque(ici)}.</p>
              ${b.resume ? html`<p>${b.resume}</p>` : ''}
              ${b.suite ? html`<p>Tendance pour le lendemain : ${b.suite.risque} sur 5, ${NIVEAUX[b.suite.risque]}.</p>` : ''}`
          : html`<p>
              Ce niveau est une tendance annoncée le ${quand(ici.emis)}, pas le bulletin du jour. Lisez-le avant toute
              sortie hors-piste.
            </p>`
      }
      ${
        voisins.length
          ? html`<p class="small">Massifs voisins : ${voisins.map(v => `${v.n} ${v.risque} sur 5`).join(', ')}.</p>`
          : ''
      }
      <p class="small">
        ${b ? `Émis le ${quand(b.emis)}, valable jusqu'au ${quand(b.fin)}. ` : ''}Source : Météo-France. Un chiffre ne
        suffit pas pour partir hors-piste.
      </p>
      <a
        class="btn ghost ibtn"
        href="https://meteofrance.com/meteo-montagne/alpes-du-nord/risques-avalanche"
        target="_blank"
        rel="noopener"
        >Bulletin du jour</a
      >`,
    'tdBera',
    true
  );
}

function afficherSos() {
  const [ici] = risques(),
    el = $('#sosBera');
  el.hidden = !ici || ici.n !== 'Haute-Tarentaise';
  if (!el.hidden)
    el.textContent = `Haute-Tarentaise aujourd'hui : ${direRisque(ici)}${ici.bulletin ? '' : ` (tendance annoncée le ${quand(ici.emis)})`}.`;
}
quandEcran('vSos', afficherSos);
// téléphone déverrouillé, autre appli quittée
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') telechargerAvalanche();
});
