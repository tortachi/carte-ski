// @ts-check
/*
 * Validation pure des positions GPS.
 * Aucun accès au navigateur : les données GeolocationPosition sont converties en objet simple avant appel.
 */

/**
 * @typedef {object} PositionGps
 * @property {number} latitude
 * @property {number} longitude
 * @property {number | null} altitude
 * @property {number | null} accuracy
 * @property {number | null} altitudeAccuracy
 * @property {number | null} timestamp
 */

/**
 * @param {unknown} v
 * @param {number} now
 * @param {number} [ageMaximumMs]
 * @returns {PositionGps | null}
 */
export function validerPositionGps(v, now, ageMaximumMs = 10 * 60 * 1000) {
  if (!v || typeof v !== 'object') return null;
  const p = /** @type {Record<string, unknown>} */ (v);
  const latitude = Number(p.latitude),
    longitude = Number(p.longitude),
    altitude = p.altitude == null ? null : Number(p.altitude),
    accuracy = p.accuracy == null ? null : Number(p.accuracy),
    altitudeAccuracy = p.altitudeAccuracy == null ? null : Number(p.altitudeAccuracy),
    timestamp = p.timestamp == null ? now : Number(p.timestamp);
  if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90) return null;
  if (!Number.isFinite(longitude) || longitude < -180 || longitude > 180) return null;
  if (altitude !== null && (!Number.isFinite(altitude) || altitude < -500 || altitude > 9000)) return null;
  if (accuracy !== null && (!Number.isFinite(accuracy) || accuracy < 0 || accuracy > 5000)) return null;
  if (
    altitudeAccuracy !== null &&
    (!Number.isFinite(altitudeAccuracy) || altitudeAccuracy < 0 || altitudeAccuracy > 5000)
  )
    return null;
  if (!Number.isFinite(timestamp) || timestamp < 0 || timestamp > now + 5 * 60 * 1000) return null;
  if (now - timestamp > ageMaximumMs) return null;
  return { latitude, longitude, altitude, accuracy, altitudeAccuracy, timestamp };
}

// Au-delà (mètres), une position ne dit plus sur quelle piste on est : ni guidage, ni heure limite
export const PRECISION_MAX = 500;
/** Position assez précise pour un calcul de trajet ? Précision inconnue : oui. @type {(p: { acc?: number | null } | null | undefined) => boolean} */
export const positionFiable = p => !!p && !(Number(p.acc) > PRECISION_MAX);

/**
 * @param {PositionGps | null} p
 * @param {number} now
 * @returns {{ niveau: 'aucune'|'ancienne'|'mauvaise'|'acceptable'|'bonne', ageMs: number, message: string }}
 */
export function qualifierPositionGps(p, now) {
  if (!p) return { niveau: 'aucune', ageMs: Infinity, message: 'Position GPS indisponible' };
  const ageMs = Math.max(0, now - (p.timestamp ?? now));
  if (ageMs > 120 * 1000) {
    return { niveau: 'ancienne', ageMs, message: 'Position GPS ancienne : ne pas partir sur cette position' };
  }
  if (p.accuracy === null)
    return { niveau: 'acceptable', ageMs, message: 'Position GPS disponible, précision inconnue' };
  if (p.accuracy > PRECISION_MAX)
    return { niveau: 'mauvaise', ageMs, message: 'Position GPS imprécise : choisissez une piste ou un village' };
  if (p.accuracy <= 30) return { niveau: 'bonne', ageMs, message: 'Position GPS précise' };
  return { niveau: 'acceptable', ageMs, message: 'Position GPS acceptable' };
}
