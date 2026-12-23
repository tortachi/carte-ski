/*
 * Relief du domaine (relief.png : altitude de chaque point d'une grille de LARGEUR_RELIEF × HAUTEUR_RELIEF, codée dans les couleurs
 * rouge et vert), et conversions de coordonnées. Utilisé par la météo, le GPS, le SOS et la vue 3D.
 */
import { CADRE_GEO, METRES_PAR_LAT, METRES_PAR_LON, projeter } from '../base/constantes.js';
export const chargerImage = u =>
  new Promise((ok, ko) => {
    const i = Object.assign(new Image(), { crossOrigin: "anonymous" });
    i.onload = () => ok(i);
    i.onerror = () => ko(new Error(u));
    // démo : adresse directe, l'hébergeur de démo redirige les images
    i.src = 'https://raw.githubusercontent.com/tortachi/carte-ski/demo-appli/' + u;
  });
export const LARGEUR_RELIEF = 512,
  HAUTEUR_RELIEF = 408,
  EXAGERATION = 1.25;
export const [X_OUEST, Z_NORD] = projeter(CADRE_GEO[0], CADRE_GEO[3]),
  [X_EST, Z_SUD] = projeter(CADRE_GEO[1], CADRE_GEO[2]);
export async function chargerAltitudes() {
  const im = await chargerImage('relief.png');
  const c = document.createElement('canvas');
  c.width = LARGEUR_RELIEF;
  c.height = HAUTEUR_RELIEF;
  const x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(im, 0, 0);
  const d = x.getImageData(0, 0, LARGEUR_RELIEF, HAUTEUR_RELIEF).data;
  const H = new Uint16Array(LARGEUR_RELIEF * HAUTEUR_RELIEF);
  for (let i = 0; i < H.length; i++) H[i] = (d[i * 4] << 8) | d[i * 4 + 1];
  return H;
}
// coordonnées de carte → [longitude, latitude]
export const deprojeter = (x, y) => [x / METRES_PAR_LON + 6.85, 45.53 - y / METRES_PAR_LAT];
export const orientationTexte = a =>
  a < 0 ? '—' : ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'][Math.round(a / 45) % 8];
export let ALTITUDES = null;
export async function altitudes() {
  if (!ALTITUDES) ALTITUDES = await chargerAltitudes();
  return ALTITUDES;
}
// Valeur d'une grille de LARGEUR_RELIEF × HAUTEUR_RELIEF au point (x, y) : moyenne pondérée des quatre cases voisines
export function interpoler(grille, x, y) {
  const c = Math.max(0, Math.min(LARGEUR_RELIEF - 1.001, ((x - X_OUEST) / (X_EST - X_OUEST)) * (LARGEUR_RELIEF - 1))),
    r = Math.max(0, Math.min(HAUTEUR_RELIEF - 1.001, ((y - Z_NORD) / (Z_SUD - Z_NORD)) * (HAUTEUR_RELIEF - 1)));
  const i = (r | 0) * LARGEUR_RELIEF + (c | 0),
    fc = c % 1,
    fr = r % 1;
  return (
    (grille[i] * (1 - fc) + grille[i + 1] * fc) * (1 - fr) +
    (grille[i + LARGEUR_RELIEF] * (1 - fc) + grille[i + LARGEUR_RELIEF + 1] * fc) * fr
  );
}
export const altitudeEn = (x, y) => (ALTITUDES ? interpoler(ALTITUDES, x, y) / 10 : 0);
