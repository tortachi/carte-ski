// @ts-check
/*
 * Séjour › Fiche médicale et forfait : ce qu'il faut dire aux secours (repris dans SOS), numéro de forfait et place
 * de la voiture. Gardé sur ce téléphone (tvi3.pense) ; rien n'est envoyé.
 */
import { $, avertir, html, objet } from '../base/outils.js';
import { ecrire, lire } from '../base/stockage.js';
import { quandEcran } from './navigation.js';
const CLE = 'tvi3.pense';
/** Champs simples : [clé, nom, exemple, longueur]. @typedef {[string, string, string, number]} Champ */
/** @type {Champ[]} */
const MEDICAL = [
  ['nom', 'Nom et âge', '', 60],
  ['prevenir', 'Personne à prévenir et son téléphone', '', 80],
  ['groupe', 'Groupe sanguin', 'O+', 10],
  ['allergies', 'Allergies', 'Pénicilline…', 120],
  ['traitements', 'Traitements et maladies', '', 160],
  ['assurance', 'Assurance : nom, contrat, téléphone', '', 120]
];
/** @type {Champ[]} */
const AFFAIRES = [
  ['forfait', 'Numéro de forfait, à donner en cas de perte', '', 40],
  ['voiture', 'Voiture garée', 'Parking, étage, place', 80]
];
/** @type {() => Record<string, string>} */
function charger() {
  const t = objet(objet(lire(CLE, {})).txt);
  return Object.fromEntries(Object.entries(t).filter(([, v]) => typeof v === 'string'));
}
/** @type {(c: Champ, v: string) => any} */
const champ = ([k, nom, ex, max], v) =>
  html`<label class="note-resto" for="pb-${k}">${nom}</label>
    <input
      type="text"
      id="pb-${k}"
      data-pense="${k}"
      maxlength="${max}"
      autocomplete="off"
      placeholder="${ex}"
      value="${v}"
    />`;
/** Fiche médicale pour les secours, en lecture (écran SOS). @type {() => string} */
export function ficheMedicaleHTML() {
  const txt = charger(),
    lignes = MEDICAL.filter(([k]) => txt[k]);
  return html`<h3>Fiche médicale</h3>
    ${
      lignes.length
        ? html`<ul class="small temps-jour">
            ${lignes.map(([k, nom]) => html`<li><span>${nom}</span><b>${txt[k]}</b></li>`)}
          </ul>`
        : html`<p class="small">
            Vide. À remplir dans Séjour : personne à prévenir, allergies, traitements, assurance.
          </p>`
    }`;
}
function afficher() {
  const txt = charger(),
    champs = (/** @type {Champ[]} */ l) => l.map(c => champ(c, txt[c[0]] ?? ''));
  $('#penseOut').innerHTML = html`<p class="small">
      Visible dans SOS, sans code, pour qui vous porte secours. Gardé sur ce téléphone et dans votre sauvegarde.
    </p>
    ${champs(MEDICAL)}
    <h4 class="sub">Forfait et voiture</h4>
    ${champs(AFFAIRES)}`;
}
quandEcran('vMe', afficher);
export function initialiserPense() {
  $('#penseOut').addEventListener('change', (/** @type {any} */ e) => {
    const k = e.target.dataset.pense;
    // le reste de la fiche est repris tel quel : il peut contenir des saisies d'une version précédente
    if (k && ecrire(CLE, { ...objet(lire(CLE, {})), txt: { ...charger(), [k]: e.target.value.trim() } }))
      avertir('Enregistré');
  });
}
