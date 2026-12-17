/* ================= Journal des erreurs (affichage) =================
 * Les erreurs sont enregistrées par logErr (js/base/erreurs.js) ; la section n'apparaît que s'il y en a. */
import { ERR_KEY, onErrLog } from '../base/erreurs.js';
import { $, arr, cut, html, toast } from '../base/outils.js';
import { load, save } from '../base/stockage.js';
import { TZ } from '../base/temps.js';
const errDate = t =>
  new Date(+t || 0).toLocaleString('fr-FR', { timeZone: TZ, dateStyle: 'short', timeStyle: 'medium' });
const errAll = () => arr(load(ERR_KEY, [])).filter(e => e && typeof e.m === 'string');
function errRender() {
  const box = $('#sErr');
  if (!box) return;
  const a = errAll();
  box.hidden = !a.length;
  $('#errList').innerHTML = html`${a
    .slice()
    .reverse()
    .map(e => html`<li>${e.m}<small>${errDate(e.t)}${e.w ? ' · ' + e.w : ''}</small></li>`)}`;
}
const errText = () =>
  errAll()
    .map(e => `${errDate(e.t)} | ${e.m}${e.w ? ' | ' + e.w : ''}`)
    .join('\n') + `\nVersion ${$('#verN').textContent} · ${navigator.userAgent}`;
// Envoyer : feuille de partage du téléphone (Mail, Messages, WhatsApp…), sinon un e-mail prérempli.
// Rien n'est envoyé tout seul : c'est l'utilisateur qui choisit à qui, et voit le texte avant d'envoyer.
$('#errSend').onclick = async () => {
  const txt = "Problèmes rencontrés par la carte Tignes – Val d'Isère :\n\n" + errText();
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
    encodeURIComponent(cut(txt, 1800));
};
$('#errCopy').onclick = async () => {
  const txt = errText();
  try {
    await navigator.clipboard.writeText(txt);
    toast('Journal copié');
  } catch (e) {
    toast('Copie impossible sur ce téléphone');
  }
};
$('#errClr').onclick = () => {
  save(ERR_KEY, []);
  errRender();
  toast('Journal effacé');
};
onErrLog(errRender);
errRender();
