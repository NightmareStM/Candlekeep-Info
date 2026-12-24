/*
 * Candlekeep Info (`cdlk`) v1.0 — C99 Reference Library Header
 *
 * Lightweight zero-dependency helpers for:
 * - Magic-bytes detection (JSON, GZIP, Zstd)
 * - BCP 47 locale matching and LocalizedText fallback resolution
 */

#ifndef CANDLEKEEP_INFO_H
#define CANDLEKEEP_INFO_H

#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

typedef enum {
    CDLK_FORMAT_UNKNOWN = 0,
    CDLK_FORMAT_JSON    = 1,
    CDLK_FORMAT_GZIP    = 2,
    CDLK_FORMAT_ZSTD    = 3
} cdlk_format_t;

/*
 * Detects payload compression format from leading magic bytes.
 */
cdlk_format_t cdlk_detect_format(const uint8_t *data, size_t size);

/*
 * Returns non-zero if `locale_a` and `locale_b` match exactly (case-insensitive)
 * or share the same BCP 47 base language (e.g. "en-US" and "en").
 */
int cdlk_locale_matches(const char *locale_a, const char *locale_b, int exact_only);

/*
 * Resolves a localized string from parallel `values` and `doc_locales` arrays
 * using the preferred locale fallback chain:
 *   1. Exact BCP 47 match
 *   2. Base language match
 *   3. Primary document language (index 0)
 *   4. First non-empty entry
 *
 * Returns a pointer to one of the strings in `values`, or NULL if none exist.
 */
const char *cdlk_resolve_localized(
    const char *const *values,
    size_t value_count,
    const char *const *doc_locales,
    size_t locale_count,
    const char *preferred_locale
);

#ifdef __cplusplus
}
#endif

#endif /* CANDLEKEEP_INFO_H */
