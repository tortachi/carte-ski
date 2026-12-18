// @ts-check
/*
 * Gestion pure de la fraîcheur des données locales : météo, conditions, fichiers hors-ligne.
 */

/**
 * @param {number | null | undefined} timestamp
 * @param {number} now
 * @param {number} [maxAgeMs]
 * @returns {'absente'|'expiree'|'anciennement'|'fraiche'}
 */
export function fresheurCache(timestamp, now, maxAgeMs = 6 * 60 * 60 * 1000) {
  if (!Number.isFinite(timestamp)) return 'absente';
  const age = now - /** @type {number} */ (timestamp);
  if (age < -5 * 60 * 1000) return 'absente';
  if (age <= maxAgeMs * 0.5) return 'fraiche';
  if (age <= maxAgeMs) return 'anciennement';
  return 'expiree';
}

/**
 * @param {unknown} v
 * @param {number} [now]
 * @returns {{ timestamp: number, expiresAt: number, source: string, [cle: string]: unknown } | null}
 */
export function validerCache(v, now = Date.now()) {
  if (!v || typeof v !== 'object') return null;
  const p = /** @type {Record<string, unknown>} */ (v);
  if (!Number.isFinite(p.timestamp) || !Number.isFinite(p.expiresAt)) return null;
  const timestamp = Number(p.timestamp),
    expiresAt = Number(p.expiresAt);
  if (timestamp > now + 5 * 60 * 1000 || expiresAt <= timestamp || expiresAt <= now) return null;
  if (typeof p.source !== 'string' || !p.source) return null;
  return /** @type {{ timestamp: number, expiresAt: number, source: string, [cle: string]: unknown }} */ ({
    ...p,
    timestamp: Number(p.timestamp),
    expiresAt: Number(p.expiresAt),
    source: p.source
  });
}
