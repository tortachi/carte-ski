/*
 * Découpage du fond de carte : images fournies avec l'appli et tuiles IGN (numéro d'une tuile ↔ longitude et
 * latitude, adresse). Partagé par la carte 2D, la vue 3D et le téléchargement hors ligne.
 */
import { METRES_PAR_LAT, METRES_PAR_LON } from '../base/constantes.js';

export const NB_TUILES = 4,
  NB_TUILES_DETAIL_X = 7,
  NB_TUILES_DETAIL_Y = 6,
  LON_DETAIL = 6.86,
  LAT_DETAIL = 45.515,
  PAS_LON_DETAIL = 0.03,
  PAS_LAT_DETAIL = 0.021;

const COUCHES_IGN = {
  plan: ['GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2', 'image/png'],
  ortho: ['ORTHOIMAGERY.ORTHOPHOTOS', 'image/jpeg'],
  cont: ['ELEVATION.CONTOUR.LINE', 'image/png']
};
export const urlTuileIgn = (L, z, x, y) =>
  `https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=${COUCHES_IGN[L][0]}&STYLE=normal&TILEMATRIXSET=PM&TILEMATRIX=${z}&TILECOL=${x}&TILEROW=${y}&FORMAT=${COUCHES_IGN[L][1]}`;
export const tuileVersLon = (x, z) => (x / 2 ** z) * 360 - 180,
  tuileVersLat = (y, z) => (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / 2 ** z))) * 180) / Math.PI;
export const lonVersTuile = (lo, z) => Math.floor(((lo + 180) / 360) * 2 ** z),
  latVersTuile = (la, z) => {
    const r = (la * Math.PI) / 180;
    return Math.floor(((1 - Math.asinh(Math.tan(r)) / Math.PI) / 2) * 2 ** z);
  };
export const projeterExact = (lo, la) => [(lo - 6.85) * METRES_PAR_LON, (45.53 - la) * METRES_PAR_LAT];
