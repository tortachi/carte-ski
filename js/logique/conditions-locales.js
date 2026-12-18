// @ts-check
/*
 * Validation des observations locales saisies hors-ligne.
 * Les observations sont expirantes et ne remplacent jamais une donnée officielle.
 */

const TYPES = new Set(['lift', 'piste', 'secteur']);
const ETATS = new Set(['ouverte', 'fermee', 'incertaine', 'attente']);

/**
 * @param {unknown} v
 * @param {number} now
 * @returns {{ id: string, type: 'lift'|'piste'|'secteur', reference: string, state: 'ouverte'|'fermee'|'incertaine'|'attente', timestamp: number, expiresAt: number, source: 'local', note: string } | null}
 */
export function validerObservationLocale(v, now) {
  if (!v || typeof v !== 'object') return null;
  const p = /** @type {Record<string, unknown>} */ (v);
  if (typeof p.id !== 'string' || p.id.length < 1 || p.id.length > 80) return null;
  if (typeof p.type !== 'string' || !TYPES.has(p.type)) return null;
  if (typeof p.reference !== 'string' || p.reference.length < 1 || p.reference.length > 100) return null;
  if (typeof p.state !== 'string' || !ETATS.has(p.state)) return null;
  if (!Number.isFinite(p.timestamp) || !Number.isFinite(p.expiresAt)) return null;
  const timestamp = Number(p.timestamp),
    expiresAt = Number(p.expiresAt);
  if (timestamp > now + 5 * 60 * 1000 || expiresAt <= timestamp) return null;
  if (expiresAt <= now) return null;
  if (expiresAt - timestamp > 12 * 60 * 60 * 1000) return null;
  const note = typeof p.note === 'string' ? p.note.slice(0, 240) : '';
  return {
    id: p.id,
    type: /** @type {'lift'|'piste'|'secteur'} */ (p.type),
    reference: p.reference,
    state: /** @type {'ouverte'|'fermee'|'incertaine'|'attente'} */ (p.state),
    timestamp,
    expiresAt,
    source: 'local',
    note
  };
}
