/*
 * Candlekeep Info (`cdlk`) v1.0 — C99 Reference Library Implementation
 */

#include "candlekeep_info.h"
#include <ctype.h>

cdlk_format_t cdlk_detect_format(const uint8_t *data, size_t size) {
    if (!data || size < 2) return CDLK_FORMAT_UNKNOWN;
    if (data[0] == 0x1F && data[1] == 0x8B) return CDLK_FORMAT_GZIP;
    if (size >= 4 && data[0] == 0x28 && data[1] == 0xB5 && data[2] == 0x2F && data[3] == 0xFD) {
        return CDLK_FORMAT_ZSTD;
    }

    size_t limit = size < 64 ? size : 64;
    for (size_t i = 0; i < limit; ++i) {
        if (!isspace((unsigned char)data[i])) {
            return data[i] == '{' ? CDLK_FORMAT_JSON : CDLK_FORMAT_UNKNOWN;
        }
    }
    return CDLK_FORMAT_UNKNOWN;
}

int cdlk_locale_matches(const char *locale_a, const char *locale_b, int exact_only) {
    if (!locale_a || !locale_b) return 0;

    size_t i = 0;
    while (locale_a[i] && locale_b[i]) {
        char ca = (char)tolower((unsigned char)locale_a[i]);
        char cb = (char)tolower((unsigned char)locale_b[i]);
        if (!exact_only && (ca == '-' || cb == '-')) {
            return ca == cb || (ca == '-' && cb == '\0') || (cb == '-' && ca == '\0');
        }
        if (ca != cb) return 0;
        ++i;
    }

    if (exact_only) {
        return locale_a[i] == '\0' && locale_b[i] == '\0';
    }
    return (locale_a[i] == '\0' || locale_a[i] == '-') &&
           (locale_b[i] == '\0' || locale_b[i] == '-');
}

const char *cdlk_resolve_localized(
    const char *const *values,
    size_t value_count,
    const char *const *doc_locales,
    size_t locale_count,
    const char *preferred_locale
) {
    if (!values || value_count == 0) return NULL;

    if (preferred_locale && preferred_locale[0] != '\0' && doc_locales) {
        size_t max_check = value_count < locale_count ? value_count : locale_count;
        /* 1. Exact BCP 47 match */
        for (size_t i = 0; i < max_check; ++i) {
            if (values[i] && values[i][0] != '\0' &&
                cdlk_locale_matches(doc_locales[i], preferred_locale, 1)) {
                return values[i];
            }
        }
        /* 2. Base language match */
        for (size_t i = 0; i < max_check; ++i) {
            if (values[i] && values[i][0] != '\0' &&
                cdlk_locale_matches(doc_locales[i], preferred_locale, 0)) {
                return values[i];
            }
        }
    }

    /* 3. Primary document language (index 0) */
    if (values[0] && values[0][0] != '\0') return values[0];

    /* 4. First non-empty fallback */
    for (size_t i = 0; i < value_count; ++i) {
        if (values[i] && values[i][0] != '\0') return values[i];
    }
    return NULL;
}
