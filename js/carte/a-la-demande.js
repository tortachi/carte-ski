// @ts-check
/*
 * Ce qui ne sert pas au premier écran : vue 3D, plan schématique, image du séjour, nouveautés. Chargé après le démarrage
 * (chargerLeReste), ou dès que l'on touche son bouton : les trajets et l'écran Aujourd'hui sont prêts plus tôt.
 */
import { noterErreur } from '../base/erreurs.js';
import { $, avertir } from '../base/outils.js';
import { VUE_3D } from '../etat.js';

const vue3d = () => import('../vue3d/vue-3d.js'),
  schema = () => import('../schema/vue-schema.js'),
  image = () => import('../resume/image.js'),
  nouveautes = () => import('../appli/nouveautes.js');

/** Le module, ou null après l'avoir dit : réseau coupé avant la fin du premier chargement. @type {<T>(charger: () => Promise<T>, nom: string) => Promise<T | null>} */
async function charger(module, nom) {
  try {
    return await module();
  } catch (e) {
    noterErreur(`${nom} : code non chargé`, 'a-la-demande.js', true);
    avertir(`${nom} : chargement impossible. Rouvrez l’appli avec du réseau`);
    return null;
  }
}

/** Une fois l'appli prête : la suite arrive sans rien retarder. */
export function chargerLeReste() {
  nouveautes()
    .then(m => m.annoncerNouveautes())
    .catch(() => {});
  for (const module of [vue3d, schema, image]) module().catch(() => {}); // redemandé par le bouton
}

export function initialiserALaDemande() {
  $('#b3d').onclick = async () => (await charger(vue3d, 'Vue 3D'))?.ouvrir3d();
  $('#bannerFly').onclick = async () => {
    await (await charger(vue3d, 'Vue 3D'))?.ouvrir3d();
    if (VUE_3D) VUE_3D.fly();
  };
  $('#bSch').onclick = async () => (await charger(schema, 'Plan'))?.ouvrirSchema();
  document.addEventListener('click', async e => {
    const b = /** @type {any} */ (e.target).closest('[data-tact=resume]');
    if (!b) return;
    e.preventDefault();
    (await charger(image, 'Image du séjour'))?.partagerResume(b);
  });
}
