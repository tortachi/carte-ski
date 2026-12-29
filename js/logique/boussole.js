// @ts-check
/*
 * Boussole, sans affichage : direction donnée par les capteurs du téléphone (événement deviceorientation), droit ou
 * couché. Sert à la carte (le haut de l'écran) et au panorama 3D (ce que voit le dos du téléphone).
 */

/** @typedef {{ webkitCompassHeading?: number, absolute?: boolean, alpha?: number | null, beta?: number | null, gamma?: number | null }} Mesure */

const RAD = Math.PI / 180;
const tour = (/** @type {number} */ d) => ((d % 360) + 360) % 360;
const capIphone = (/** @type {Mesure} */ e) =>
  typeof e.webkitCompassHeading === 'number' && e.webkitCompassHeading >= 0 ? e.webkitCompassHeading : null;

/**
 * Cap du haut de l'écran, en degrés depuis le nord (sens horaire), ou null si le capteur ne le donne pas. Les capteurs
 * donnent celui du haut du téléphone : couché, l'écran est tourné de « angle » par rapport à lui.
 * @param {Mesure} e
 * @param {number} angle rotation de l'écran (screen.orientation.angle) : 0 droit, 90 ou 270 couché
 * @returns {number | null}
 */
export function capEcran(e, angle) {
  const iphone = capIphone(e);
  if (iphone !== null) return tour(iphone + angle);
  return e.absolute && typeof e.alpha === 'number' ? tour(360 - e.alpha + angle) : null;
}

/**
 * Direction regardée à travers un téléphone tenu debout devant soi : cap en degrés, hauteur en degrés au-dessus de
 * l'horizon (null si inconnue).
 * @param {Mesure} e
 * @param {number} angle
 * @returns {{ cap: number, hauteur: number | null } | null}
 */
export function regard(e, angle) {
  const incline = typeof e.beta === 'number' && typeof e.gamma === 'number',
    a = (e.alpha || 0) * RAD,
    b = (e.beta || 0) * RAD,
    c = (e.gamma || 0) * RAD;
  const hauteur = incline ? Math.asin(Math.max(-1, Math.min(1, -Math.cos(b) * Math.cos(c)))) / RAD : null;
  const iphone = capIphone(e);
  if (iphone !== null) return { cap: tour(iphone + angle), hauteur };
  if (!e.absolute || typeof e.alpha !== 'number') return null;
  if (!incline) return { cap: tour(360 - e.alpha + angle), hauteur };
  // Android : direction du dos du téléphone, à partir des trois angles (norme DeviceOrientation du W3C)
  const est = -(Math.cos(a) * Math.sin(c) + Math.sin(a) * Math.sin(b) * Math.cos(c)),
    nord = -(Math.sin(a) * Math.sin(c) - Math.cos(a) * Math.sin(b) * Math.cos(c));
  return { cap: tour(Math.atan2(est, nord) / RAD), hauteur };
}
