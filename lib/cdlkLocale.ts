export type LocalizedText = string | Array<string | null>;

function normalizeLocale(code: string): string {
  return code.trim().replace(/_/g, '-').toLowerCase();
}

/**
 * Risolve un campo `LocalizedText` secondo la catena di fallback:
 * 1. Lingua preferita (match esatto BCP 47, poi match sulla lingua base es. `en-US` -> `en`)
 * 2. Lingua primaria del documento (`locales[0]`)
 * 3. Primo valore non-null disponibile nell'array
 */
export function resolveLocalizedText(
  value: LocalizedText | undefined | null,
  locales?: string[],
  preferredLocales?: string[]
): string | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed || undefined;
  }
  if (!Array.isArray(value) || value.length === 0) return undefined;

  const docLocales = (locales || []).map(normalizeLocale);
  const prefs = (preferredLocales || []).map(normalizeLocale).filter(Boolean);

  for (const pref of prefs) {
    // 1. Match esatto BCP 47
    const exactIdx = docLocales.indexOf(pref);
    if (exactIdx >= 0 && exactIdx < value.length) {
      const candidate = value[exactIdx];
      if (typeof candidate === 'string' && candidate.trim()) return candidate.trim();
    }
    // 2. Match sulla lingua base (es. en-US -> en o en -> en-US)
    const prefBase = pref.split('-')[0];
    const baseIdx = docLocales.findIndex((l) => l === prefBase || l.split('-')[0] === prefBase);
    if (baseIdx >= 0 && baseIdx < value.length) {
      const candidate = value[baseIdx];
      if (typeof candidate === 'string' && candidate.trim()) return candidate.trim();
    }
  }

  // 3. Lingua primaria del file (indice 0)
  if (typeof value[0] === 'string' && value[0].trim()) {
    return value[0].trim();
  }

  // 4. Primo valore non-null disponibile
  for (const entry of value) {
    if (typeof entry === 'string' && entry.trim()) {
      return entry.trim();
    }
  }
  return undefined;
}

/**
 * Compatta un `LocalizedText`:
 * - Predilige `""` al posto di `null` per gli slot intermedi mancanti (2 caratteri in meno).
 * - Esegue il trailing trim dei `""`/`null` finali.
 * - Se monolingua (lunghezza 1) o se tutte le varianti non vuote coincidono con la prima,
 *   collassa in una semplice `string`.
 * - Se totalmente vuoto, restituisce `undefined` in modo che la proprietà venga omessa dal JSON.
 */
export function compactLocalizedText(value: LocalizedText | undefined | null): LocalizedText | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed || undefined;
  }
  if (!Array.isArray(value)) return undefined;

  const cleaned: string[] = value.map((item) => {
    if (typeof item !== 'string') return '';
    return item.trim();
  });

  // Trailing trim di "" / vuoti finali
  while (cleaned.length > 0 && cleaned[cleaned.length - 1] === '') {
    cleaned.pop();
  }
  if (cleaned.length === 0) return undefined;

  const first = cleaned[0];
  if (cleaned.length === 1) {
    return first || undefined;
  }

  if (first !== '' && cleaned.every((entry) => entry === '' || entry === first)) {
    return first;
  }

  return cleaned;
}

export function normalizeLocalizedText(raw: unknown): LocalizedText | undefined {
  if (typeof raw === 'string') {
    return compactLocalizedText(raw);
  }
  if (Array.isArray(raw)) {
    return compactLocalizedText(raw as Array<string | null>);
  }
  return undefined;
}

const GENRE_DICTIONARY: Record<string, { it: string; en: string }> = {
  action: { it: 'Azione', en: 'Action' },
  adventure: { it: 'Avventura', en: 'Adventure' },
  animation: { it: 'Animazione', en: 'Animation' },
  anime: { it: 'Anime', en: 'Anime' },
  comedy: { it: 'Commedia', en: 'Comedy' },
  crime: { it: 'Crime', en: 'Crime' },
  documentary: { it: 'Documentario', en: 'Documentary' },
  drama: { it: 'Drammatico', en: 'Drama' },
  family: { it: 'Famiglia', en: 'Family' },
  fantasy: { it: 'Fantasy', en: 'Fantasy' },
  history: { it: 'Storico', en: 'History' },
  horror: { it: 'Horror', en: 'Horror' },
  music: { it: 'Musica', en: 'Music' },
  mystery: { it: 'Mistero', en: 'Mystery' },
  romance: { it: 'Romantico', en: 'Romance' },
  scifi: { it: 'Fantascienza', en: 'Sci-Fi' },
  'sci-fi': { it: 'Fantascienza', en: 'Sci-Fi' },
  thriller: { it: 'Thriller', en: 'Thriller' },
  war: { it: 'Guerra', en: 'War' },
  western: { it: 'Western', en: 'Western' },
};

const CAST_ROLE_DICTIONARY: Record<string, { it: string; en: string }> = {
  main: { it: 'Protagonista', en: 'Main' },
  supporting: { it: 'Secondario', en: 'Supporting' },
  guest: { it: 'Ospite', en: 'Guest' },
  voice: { it: 'Doppiatore', en: 'Voice' },
  cameo: { it: 'Cameo', en: 'Cameo' },
};

export function localizeGenre(code: string, english: boolean): string {
  const key = code.trim().toLowerCase();
  const hit = GENRE_DICTIONARY[key];
  return hit ? (english ? hit.en : hit.it) : code;
}

export function localizeCastRole(role: string, english: boolean): string {
  const key = role.trim().toLowerCase();
  const hit = CAST_ROLE_DICTIONARY[key];
  return hit ? (english ? hit.en : hit.it) : role;
}
