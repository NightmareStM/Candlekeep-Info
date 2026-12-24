import zlib from 'zlib';
import {
  CandlekeepCastMember,
  CandlekeepCompression,
  CandlekeepDocument,
  CandlekeepPlaybackMarkers,
  CandlekeepTimeRange,
  CandlekeepXRayAppearance,
  LocalizedText,
} from '../../shared/types';
import { normalizeLocalizedText, resolveLocalizedText } from '../../shared/cdlkLocale';

/**
 * Codec transport-agnostic per Candlekeep Metadata (`cdlk`).
 * Rileva automaticamente plain JSON UTF-8, GZIP (1F 8B) e Zstandard (28 B5 2F FD).
 */
export class CdlkCodec {
  public static detectFormat(buffer: Buffer): CandlekeepCompression | 'unknown' {
    if (!buffer || buffer.length < 2) return 'unknown';
    if (buffer[0] === 0x1f && buffer[1] === 0x8b) return 'gzip';
    if (
      buffer.length >= 4 &&
      buffer[0] === 0x28 &&
      buffer[1] === 0xb5 &&
      buffer[2] === 0x2f &&
      buffer[3] === 0xfd
    ) {
      return 'zstd';
    }
    const trimmed = buffer.subarray(0, Math.min(buffer.length, 64)).toString('utf8').trimStart();
    if (trimmed.startsWith('{')) return 'none';
    return 'unknown';
  }

  public static decode(buffer: Buffer): CandlekeepDocument | null {
    try {
      const format = this.detectFormat(buffer);
      let jsonBytes: Buffer;

      if (format === 'gzip') {
        jsonBytes = zlib.gunzipSync(buffer);
      } else if (format === 'zstd') {
        const zstdDecompress = (zlib as any).zstdDecompressSync;
        if (typeof zstdDecompress !== 'function') {
          console.warn('[CDLK] Payload Zstd rilevato ma zstdDecompressSync non è disponibile in questo runtime Node.');
          return null;
        }
        jsonBytes = zstdDecompress(buffer);
      } else if (format === 'none') {
        jsonBytes = buffer;
      } else {
        // Tentativo finale di decodifica base64 (es. tag MP4)
        const asText = buffer.toString('utf8').trim();
        if (/^[A-Za-z0-9+/=]+$/.test(asText) && asText.length >= 12) {
          const decoded = Buffer.from(asText, 'base64');
          if (this.detectFormat(decoded) !== 'unknown') {
            return this.decode(decoded);
          }
        }
        return null;
      }

      const parsed = JSON.parse(jsonBytes.toString('utf8'));
      return this.normalize(parsed);
    } catch (err) {
      console.warn('[CDLK] Impossibile decodificare il payload Candlekeep Metadata:', err);
      return null;
    }
  }

  public static encode(
    doc: CandlekeepDocument,
    compression: CandlekeepCompression = 'none',
    pretty = true
  ): Buffer {
    const clean = this.normalize(doc) || { schemaVersion: '1.0' };
    const jsonString = pretty ? JSON.stringify(clean, null, 2) : JSON.stringify(clean);
    const raw = Buffer.from(jsonString, 'utf8');

    if (compression === 'gzip') {
      return zlib.gzipSync(raw, { level: 9 });
    }
    if (compression === 'zstd') {
      const zstdCompress = (zlib as any).zstdCompressSync;
      if (typeof zstdCompress === 'function') {
        return zstdCompress(raw);
      }
      // Fallback sicuro su GZIP se il runtime Node non espone zstdCompressSync
      return zlib.gzipSync(raw, { level: 9 });
    }
    return raw;
  }

  private static normalizeRange(raw: any): CandlekeepTimeRange | undefined {
    if (!raw || typeof raw !== 'object') return undefined;
    const startMs = Number(raw.startMs);
    const endMs = Number(raw.endMs);
    if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || startMs < 0 || endMs <= startMs) {
      return undefined;
    }
    const label = normalizeLocalizedText(raw.label);
    return {
      startMs: Math.round(startMs),
      endMs: Math.round(endMs),
      ...(label !== undefined ? { label } : {}),
    };
  }

  public static normalize(raw: any): CandlekeepDocument | null {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;

    const doc: CandlekeepDocument = {
      schemaVersion: typeof raw.schemaVersion === 'string' && raw.schemaVersion.trim() ? raw.schemaVersion.trim() : '1.0',
    };

    if (Array.isArray(raw.locales)) {
      const locales = Array.from(
        new Set(
          raw.locales
            .map((l: any) => (typeof l === 'string' ? l.trim() : ''))
            .filter(Boolean)
        )
      ) as string[];
      if (locales.length > 0) {
        doc.locales = locales;
      }
    }

    const validContentTypes = new Set(['movie', 'episode', 'ova', 'special']);
    if (typeof raw.contentType === 'string' && validContentTypes.has(raw.contentType)) {
      doc.contentType = raw.contentType;
    }

    if (typeof raw.imdbId === 'string' && raw.imdbId.trim()) doc.imdbId = raw.imdbId.trim();
    if (Number.isFinite(Number(raw.anilistId)) && Number(raw.anilistId) > 0) doc.anilistId = Number(raw.anilistId);
    if (Number.isFinite(Number(raw.tmdbId)) && Number(raw.tmdbId) > 0) doc.tmdbId = Number(raw.tmdbId);
    if (Number.isFinite(Number(raw.tvdbId)) && Number(raw.tvdbId) > 0) doc.tvdbId = Number(raw.tvdbId);
    if (Number.isFinite(Number(raw.malId)) && Number(raw.malId) > 0) doc.malId = Number(raw.malId);

    const isMonolingual = !doc.locales || doc.locales.length <= 1;
    const normLoc = (v: unknown): LocalizedText | undefined => {
      const n = normalizeLocalizedText(v);
      if (n === undefined) return undefined;
      if (isMonolingual && Array.isArray(n)) {
        return resolveLocalizedText(n, doc.locales);
      }
      return n;
    };

    const localizedFields = [
      'title',
      'seriesTitle',
      'tagline',
      'synopsis',
      'episodeSynopsis',
      'suggestedCollection',
    ] as const;

    for (const key of localizedFields) {
      const val = normLoc(raw[key]);
      if (val !== undefined) {
        (doc as any)[key] = val;
      }
    }

    const strFields = [
      'originalTitle',
      'sortTitle',
      'releaseDate',
      'ageRating',
      'originalLanguage',
      'productionCompany',
      'productionUrl',
      'officialUrl',
      'poster',
      'backdrop',
      'clearLogo',
    ] as const;

    for (const key of strFields) {
      if (typeof raw[key] === 'string' && raw[key].trim()) {
        (doc as any)[key] = raw[key].trim();
      }
    }
    if (!doc.productionCompany && typeof raw.studio === 'string' && raw.studio.trim()) {
      doc.productionCompany = raw.studio.trim();
    }

    if (Number.isFinite(Number(raw.seasonNumber))) doc.seasonNumber = Number(raw.seasonNumber);
    if (Number.isFinite(Number(raw.episodeNumber))) doc.episodeNumber = Number(raw.episodeNumber);
    if (Number.isFinite(Number(raw.absoluteEpisodeNumber))) doc.absoluteEpisodeNumber = Number(raw.absoluteEpisodeNumber);
    if (Number.isFinite(Number(raw.releaseYear)) && Number(raw.releaseYear) > 1800) {
      doc.releaseYear = Number(raw.releaseYear);
    }

    if (Array.isArray(raw.genres)) {
      const genres = raw.genres.map((g: any) => String(g).trim()).filter(Boolean);
      if (genres.length) doc.genres = genres;
    }
    if (Array.isArray(raw.tags)) {
      const tags = raw.tags.map((t: any) => String(t).trim()).filter(Boolean);
      if (tags.length) doc.tags = tags;
    }
    if (Array.isArray(raw.collections)) {
      const cols = raw.collections
        .map((c: any) => normLoc(c))
        .filter((c: LocalizedText | undefined): c is LocalizedText => c !== undefined);
      if (cols.length) doc.collections = cols;
    }

    if (raw.markers && typeof raw.markers === 'object') {
      const m = raw.markers;
      const markers: CandlekeepPlaybackMarkers = {};
      const recap = this.normalizeRange(m.recap);
      const intro = this.normalizeRange(m.intro ?? m.opening);
      const outro = this.normalizeRange(m.outro ?? m.ending);
      const credits = this.normalizeRange(m.credits);
      if (recap) markers.recap = recap;
      if (intro) markers.intro = intro;
      if (outro) markers.outro = outro;
      if (credits) markers.credits = credits;

      if (Array.isArray(m.postCreditsScenes)) {
        const scenes = m.postCreditsScenes.map((s: any) => this.normalizeRange(s)).filter(Boolean) as CandlekeepTimeRange[];
        if (scenes.length) markers.postCreditsScenes = scenes;
      }

      const rawChapters = Array.isArray(m.chapters) ? m.chapters : Array.isArray(m.highlights) ? m.highlights : null;
      if (rawChapters) {
        const chapters = rawChapters
          .map((c: any) => {
            if (!c || !Number.isFinite(Number(c.startMs))) return null;
            const chTitle = normalizeLocalizedText(c.title);
            if (chTitle === undefined) return null;
            return {
              startMs: Math.max(0, Math.round(Number(c.startMs))),
              ...(Number.isFinite(Number(c.endMs)) ? { endMs: Math.round(Number(c.endMs)) } : {}),
              title: chTitle,
              ...(typeof c.thumbnail === 'string' ? { thumbnail: c.thumbnail } : {}),
            };
          })
          .filter(Boolean) as any[];
        if (chapters.length) markers.chapters = chapters;
      }

      if (Object.keys(markers).length > 0) {
        doc.markers = markers;
      }
    }

    if (Array.isArray(raw.cast)) {
      const cast: CandlekeepCastMember[] = [];
      raw.cast.forEach((c: any, idx: number) => {
        if (!c || typeof c !== 'object') return;
        const castId =
          typeof c.castId === 'string' && c.castId.trim()
            ? c.castId.trim()
            : `cast${String(idx + 1).padStart(2, '0')}`;
        const actorName = normalizeLocalizedText(c.actorName);
        const characterName = normalizeLocalizedText(c.characterName);
        const characterNote = normalizeLocalizedText(c.characterNote);
        const trivia = normalizeLocalizedText(c.trivia);
        cast.push({
          castId,
          ...(actorName !== undefined ? { actorName } : {}),
          ...(characterName !== undefined ? { characterName } : {}),
          ...(typeof c.role === 'string' ? { role: c.role as any } : {}),
          ...(typeof c.imdbPersonId === 'string' && c.imdbPersonId.trim() ? { imdbPersonId: c.imdbPersonId.trim() } : {}),
          ...(typeof c.avatar === 'string' && c.avatar.trim() ? { avatar: c.avatar.trim() } : {}),
          ...(characterNote !== undefined ? { characterNote } : {}),
          ...(trivia !== undefined ? { trivia } : {}),
        });
      });
      if (cast.length) doc.cast = cast;
    }

    if (Array.isArray(raw.appearances)) {
      const appearances: CandlekeepXRayAppearance[] = raw.appearances
        .filter(
          (a: any) =>
            a &&
            Number.isFinite(Number(a.startMs)) &&
            Number.isFinite(Number(a.endMs)) &&
            Number(a.endMs) > Number(a.startMs) &&
            Array.isArray(a.castIds) &&
            a.castIds.length > 0
        )
        .map((a: any) => {
          const sceneNote = normalizeLocalizedText(a.sceneNote);
          return {
            startMs: Math.max(0, Math.round(Number(a.startMs))),
            endMs: Math.round(Number(a.endMs)),
            castIds: a.castIds.map((id: any) => String(id).trim()).filter(Boolean),
            ...(sceneNote !== undefined ? { sceneNote } : {}),
          };
        })
        .sort((a: CandlekeepXRayAppearance, b: CandlekeepXRayAppearance) => a.startMs - b.startMs);
      if (appearances.length) doc.appearances = appearances;
    }

    return doc;
  }
}
