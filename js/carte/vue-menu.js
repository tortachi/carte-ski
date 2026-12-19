/*
 * Menu « Vue » de la carte : ouvre et ferme le groupe Schéma et 3D. Un choix le ferme ; Échap, un toucher
 * ailleurs ou le bouton lui-même le ferment.
 */
import { $ } from '../base/outils.js';

const bouton = $('#bVue'),
  menu = $('#vueM');
const ouvrir = on => {
  menu.hidden = !on;
  bouton.setAttribute('aria-expanded', String(on));
};
bouton.addEventListener('click', () => ouvrir(menu.hidden));
menu.addEventListener('click', () => ouvrir(false));
document.addEventListener('click', e => {
  if (!menu.hidden && !e.target.closest('#vueM, #bVue')) ouvrir(false);
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && !menu.hidden) {
    ouvrir(false);
    bouton.focus();
  }
});
