// @ts-check
/*
 * Batterie faible : propose l'économie d'énergie à 20 %, et prévient à 10 % avec l'heure limite de retour, tant que le
 * téléphone peut encore appeler. Le niveau n'est donné que par Chrome et Android ; Safari le refuse : rien ne s'affiche.
 */
import { $, avertir } from '../base/outils.js';
import { ecrire } from '../base/stockage.js';
import { REGLAGES } from '../etat.js';
import { bandeauAnnuler } from '../ouvertures/interface.js';
import { signaler } from '../base/evenements.js';
/** @typedef {{ level: number, charging: boolean, addEventListener: (nom: string, f: () => void) => void }} Batterie */
const FAIBLE = 0.2,
  PRESQUE_VIDE = 0.1;
// dit une fois par décharge : un téléphone rechargé puis vidé prévient de nouveau
let dit = 1;
function economiser() {
  REGLAGES.eco = true;
  ecrire('tvi3.set', REGLAGES);
  signaler('eco');
  avertir('Économie de batterie activée. Pour l’arrêter : Séjour › Réglages');
}
/** @type {(b: Batterie) => void} */
function verifier(b) {
  if (b.charging || b.level > FAIBLE) {
    dit = 1;
    return;
  }
  const p = Math.round(b.level * 100);
  if (b.level <= PRESQUE_VIDE && dit > PRESQUE_VIDE) {
    dit = PRESQUE_VIDE;
    const retour = $('#retPill');
    avertir(
      `Batterie à ${p} %. ${retour.hidden ? 'Retenez votre heure de retour' : retour.textContent + '. Retenez-le'}, envoyez votre position aux autres, puis gardez le reste pour appeler : 112.`,
      true
    );
  } else if (dit > FAIBLE) {
    dit = FAIBLE;
    if (REGLAGES.eco) avertir(`Batterie à ${p} % : baissez la luminosité et gardez le téléphone au chaud`, true);
    else
      bandeauAnnuler(`Batterie à ${p} % : thème sombre, GPS espacé, sans 3D ?`, economiser, {
        bouton: 'Économiser',
        duree: 20000
      });
  }
}
export function initialiserBatterie() {
  const lire = /** @type {any} */ (navigator).getBattery;
  if (typeof lire !== 'function') return;
  lire
    .call(navigator)
    .then((/** @type {Batterie} */ b) => {
      for (const nom of ['levelchange', 'chargingchange']) b.addEventListener(nom, () => verifier(b));
      verifier(b);
    })
    .catch(() => {}); // refusé : l'appli marche sans
}
