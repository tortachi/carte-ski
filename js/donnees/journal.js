// @ts-check
/* ================= Journal des erreurs (affichage) =================
 * Les erreurs sont enregistrées par noterErreur (js/base/erreurs.js) ; la section n'apparaît que s'il y en a. */
import { CLE_ERREURS, surErreurNotee } from '../base/erreurs.js';
import { $, avertir, couper, html, tableau } from '../base/outils.js';
import { ecrire, lire } from '../base/stockage.js';
import { FUSEAU } from '../base/temps.js';
/** @type {(t: unknown) => string} */
const dateErreur = t =>
  new Date(+t || 0).toLocaleString('fr-FR', { timeZone: FUSEAU, dateStyle: 'short', timeStyle: 'medium' });
const toutesErreurs = () => tableau(lire(CLE_ERREURS, [])).filter(e => e && typeof e.m === 'string');
// Ligne d'une erreur : date · catégorie · version · lieu (les entrées anciennes n'ont pas de catégorie ni de version)
/** @type {(e: Record<string, any>) => string} */
const libelleErreur = e =>
  [dateErreur(e.t), e.c, e.v ? 'v. ' + e.v : '', e.n > 1 ? e.n + ' fois' : '', e.w].filter(Boolean).join(' · ');
function afficherJournal() {
  const box = $('#sErr');
  if (!box) return;
  const a = toutesErreurs();
  box.hidden = !a.length;
  $('#errList').innerHTML = html`${a
    .slice()
    .reverse()
    .map(e => html`<li>${e.m}<small>${libelleErreur(e)}</small></li>`)}`;
}
const texteJournal = () =>
  toutesErreurs()
    .map(e => `${libelleErreur(e)} | ${e.m}`)
    .join('\n') + `\nVersion ${$('#verN').textContent}`;
// Envoyer : feuille de partage du téléphone (Mail, Messages, WhatsApp…), sinon un e-mail prérempli.
// Rien n'est envoyé tout seul : c'est l'utilisateur qui choisit à qui, et voit le texte avant d'envoyer.
surErreurNotee(afficherJournal);
afficherJournal();
// Journal des erreurs : boutons d'envoi, de copie et d'effacement (posés une fois par initialiserJournal(), appelée par js/main.js)
export function initialiserJournal() {
  $('#errSend').onclick = async () => {
    const txt = "Problèmes rencontrés par la carte Tignes – Val d'Isère :\n\n" + texteJournal();
    try {
      if (navigator.share) {
        await navigator.share({ title: 'Journal des erreurs – carte ski', text: txt });
        return;
      }
    } catch (e) {
      if (e.name === 'AbortError') return;
    }
    location.href =
      'mailto:?subject=' +
      encodeURIComponent('Journal des erreurs – carte ski') +
      '&body=' +
      encodeURIComponent(couper(txt, 1800));
  };
  $('#errCopy').onclick = async () => {
    const txt = texteJournal();
    try {
      await navigator.clipboard.writeText(txt);
      avertir('Journal copié');
    } catch (e) {
      avertir('Copie impossible sur ce téléphone');
    }
  };
  $('#errClr').onclick = () => {
    ecrire(CLE_ERREURS, []);
    afficherJournal();
    avertir('Journal effacé');
  };
}
