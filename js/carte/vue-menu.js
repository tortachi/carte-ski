/*
 * Menu « Vue » de la carte : ouvre et ferme le groupe Schéma, 3D et zoom. Un choix de Schéma ou de 3D le ferme ;
 * le zoom le laisse ouvert ; Échap, un toucher ailleurs ou le bouton lui-même le ferment.
 */
import { $ } from '../base/outils.js';

const bouton = $('#bVue'),
  menu = $('#vueM');
const ouvrir = on => {
  menu.hidden = !on;
  bouton.setAttribute('aria-expanded', String(on));
};
bouton.addEventListener('click', () => ouvrir(menu.hidden));
menu.addEventListener('click', e => {
  if (!e.target.closest('#zin, #zout, #zfit')) ouvrir(false);
});
document.addEventListener('click', e => {
  if (!menu.hidden && !e.target.closest('#vueM, #bVue')) ouvrir(false);
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && !menu.hidden) {
    ouvrir(false);
    bouton.focus();
  }
});
