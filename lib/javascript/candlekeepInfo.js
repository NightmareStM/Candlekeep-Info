/**
 * Candlekeep Info (`cdlk`) v1.0 — Vanilla JS All-in-One Module (Browser & ESM)
 *
 * Single import exposing locale helpers, transport-agnostic codec, and X-Ray lookup.
 */

export * from './cdlkLocale.js';
export * from './cdlkCodec.js';

/**
 * Finds all cast entries active at `timestampMs` from a parsed `cdlk` document.
 *
 * @param {Record<string, any>} doc
 * @param {number} timestampMs
 * @returns {Array<Record<string, any>>}
 */
export function findActiveCastAt(doc, timestampMs) {
  if (!doc || !Array.isArray(doc.appearances) || !Array.isArray(doc.cast)) return [];
  const castMap = new Map();
  for (const member of doc.cast) {
    if (member && member.castId) castMap.set(member.castId, member);
  }
  const activeIds = new Set();
  for (const app of doc.appearances) {
    if (
      app &&
      timestampMs >= app.startMs &&
      timestampMs <= app.endMs &&
      Array.isArray(app.castIds)
    ) {
      for (const id of app.castIds) activeIds.add(id);
    }
  }
  return Array.from(activeIds)
    .map((id) => castMap.get(id))
    .filter(Boolean);
}
