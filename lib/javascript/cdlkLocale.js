/**
 * Candlekeep Info (`cdlk`) v1.0 — Vanilla JS Locale Helpers (Browser & ESM)
 */

/**
 * Normalizes a BCP 47 language code to lowercase.
 * @param {string} locale
 * @returns {string}
 */
export function normalizeLocale(locale) {
  return String(locale || '').trim().toLowerCase();
}

/**
 * Resolves a polymorphic `LocalizedText` (`string | (string | null)[]`)
 * using the standard fallback chain:
 * 1. Preferred locales (exact BCP 47 match, then base language match)
 * 2. Primary document locale (`locales[0]`)
 * 3. First non-empty entry in the array
 *
 * @param {string | (string | null | undefined)[] | null | undefined} value
 * @param {string[]} [locales]
 * @param {string[]} [preferredLocales]
 * @returns {string}
 */
export function resolveLocalizedText(value, locales = [], preferredLocales = []) {
  if (typeof value === 'string') return value.trim();
  if (!Array.isArray(value) || value.length === 0) return '';

  const normalizedDoc = locales.map(normalizeLocale);

  for (const prefRaw of preferredLocales) {
    const pref = normalizeLocale(prefRaw);
    if (!pref) continue;

    // 1. Exact BCP 47 match
    const exactIdx = normalizedDoc.indexOf(pref);
    if (exactIdx !== -1 && typeof value[exactIdx] === 'string' && value[exactIdx].trim()) {
      return value[exactIdx].trim();
    }

    // 2. Base language match (e.g. 'en-us' -> 'en')
    const base = pref.split('-')[0];
    const baseIdx = normalizedDoc.findIndex((l) => l.split('-')[0] === base);
    if (baseIdx !== -1 && typeof value[baseIdx] === 'string' && value[baseIdx].trim()) {
      return value[baseIdx].trim();
    }
  }

  // 3. Primary document language (locales[0])
  if (typeof value[0] === 'string' && value[0].trim()) {
    return value[0].trim();
  }

  // 4. First non-empty fallback
  for (const item of value) {
    if (typeof item === 'string' && item.trim()) return item.trim();
  }
  return '';
}

/**
 * Compacts a `LocalizedText` value according to v1.0 rules:
 * - Uses `""` instead of `null` for missing intermediate locales
 * - Applies trailing trim (removes trailing `""` / `null`)
 * - Collapses monolingual or identical-translation arrays into a plain `string`
 * - Returns `undefined` when completely empty
 *
 * @param {string | (string | null | undefined)[] | null | undefined} value
 * @param {string[]} [locales]
 * @returns {string | string[] | undefined}
 */
export function compactLocalizedText(value, locales = []) {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed ? trimmed : undefined;
  }
  if (!Array.isArray(value) || value.length === 0) return undefined;

  const cleaned = value.map((v) => (typeof v === 'string' ? v.trim() : ''));
  while (cleaned.length > 0 && cleaned[cleaned.length - 1] === '') {
    cleaned.pop();
  }
  if (cleaned.length === 0) return undefined;

  if (locales.length <= 1 || cleaned.length === 1) {
    return cleaned[0] || undefined;
  }

  const nonEmpty = cleaned.filter(Boolean);
  if (nonEmpty.length > 0 && nonEmpty.every((entry) => entry === cleaned[0])) {
    return cleaned[0];
  }

  return cleaned;
}
