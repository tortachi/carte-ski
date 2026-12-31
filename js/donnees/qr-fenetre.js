// @ts-check
/*
 * Fenêtre « QR code » : un lien à lire avec l'appareil photo de l'autre téléphone, sans réseau ni messagerie.
 */
import { $, avertir, html } from '../base/outils.js';
import { qrSvg } from '../logique/qr.js';
/** @type {(titre: string, lien: string) => void} */
export function montrerQr(titre, lien) {
  const q = qrSvg(lien);
  if (!q) return void avertir('Lien trop long pour un QR code : utilisez « Renvoyer »');
  $('#dlgQrT').textContent = titre;
  // toujours noir sur blanc, même en mode sombre : sinon beaucoup de lecteurs échouent
  $('#qrOut').innerHTML = html`<svg class="qr" viewBox="0 0 ${q.n} ${q.n}" role="img" aria-label="QR code du lien">
    <rect width="${q.n}" height="${q.n}" fill="#fff" />
    <path d="${q.d}" fill="#000" />
  </svg>`;
  $('#dlgQr').classList.add('on');
}
export function initialiserQr() {
  $('#qrX').onclick = () => $('#dlgQr').classList.remove('on');
}
