<?php

declare(strict_types=1);

/**
 * Candlekeep Info (`cdlk`) v1.0 — PHP All-in-One Reference Library (PHP 8.0+)
 *
 * Zero external dependencies. Provides:
 * - Automatic magic-bytes detection (plain JSON UTF-8, GZIP, Zstd)
 * - Built-in GZIP compression / decompression (`gzdecode` / `gzencode`)
 * - LocalizedText fallback resolution (exact BCP 47 -> base language -> locales[0] -> first non-empty)
 * - LocalizedText compaction (empty string skips, trailing trim, monolingual collapse)
 * - X-Ray cast appearance lookup at a given timestamp in milliseconds
 */

namespace Candlekeep\Metadata;

final class CandlekeepInfo
{
    public const FORMAT_UNKNOWN = 'unknown';
    public const FORMAT_JSON = 'none';
    public const FORMAT_GZIP = 'gzip';
    public const FORMAT_ZSTD = 'zstd';

    /**
     * Detects the compression format of a `cdlk` payload from its leading magic bytes.
     */
    public static function detectFormat(string $data): string
    {
        $len = strlen($data);
        if ($len < 2) {
            return self::FORMAT_UNKNOWN;
        }

        if (ord($data[0]) === 0x1F && ord($data[1]) === 0x8B) {
            return self::FORMAT_GZIP;
        }

        if (
            $len >= 4 &&
            ord($data[0]) === 0x28 &&
            ord($data[1]) === 0xB5 &&
            ord($data[2]) === 0x2F &&
            ord($data[3]) === 0xFD
        ) {
            return self::FORMAT_ZSTD;
        }

        $head = ltrim(substr($data, 0, min($len, 64)));
        return str_starts_with($head, '{') ? self::FORMAT_JSON : self::FORMAT_UNKNOWN;
    }

    /**
     * Decodes a `cdlk` binary payload (plain JSON or GZIP) into an associative array.
     * Pass `$zstdDecompress` if Zstandard support is needed.
     *
     * @param callable(string): string|null $zstdDecompress
     * @return array<string, mixed>|null
     */
    public static function decode(string $data, ?callable $zstdDecompress = null): ?array
    {
        $format = self::detectFormat($data);

        if ($format === self::FORMAT_JSON) {
            $json = $data;
        } elseif ($format === self::FORMAT_GZIP) {
            $decoded = @gzdecode($data);
            if ($decoded === false) {
                return null;
            }
            $json = $decoded;
        } elseif ($format === self::FORMAT_ZSTD) {
            if ($zstdDecompress === null) {
                throw new \RuntimeException('Zstd payload detected; pass a $zstdDecompress callable to decode it.');
            }
            $json = $zstdDecompress($data);
        } else {
            return null;
        }

        $parsed = json_decode($json, true);
        return is_array($parsed) && !array_is_list($parsed) ? $parsed : null;
    }

    /**
     * Encodes a `cdlk` document array into plain JSON or GZIP bytes.
     *
     * @param array<string, mixed> $doc
     */
    public static function encode(array $doc, bool $gzip = false, bool $pretty = false): string
    {
        $flags = JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES;
        if ($pretty) {
            $flags |= JSON_PRETTY_PRINT;
        }

        $json = json_encode($doc, $flags);
        if ($json === false) {
            throw new \RuntimeException('Failed to encode Candlekeep document to JSON: ' . json_last_error_msg());
        }

        if ($gzip) {
            $compressed = gzencode($json, 6);
            if ($compressed === false) {
                throw new \RuntimeException('Failed to gzip-compress Candlekeep JSON payload.');
            }
            return $compressed;
        }

        return $json;
    }

    /**
     * Resolves a polymorphic `LocalizedText` (`string | array<string|null>`)
     * using the standard fallback chain:
     * 1. Preferred locales (exact BCP 47 match, then base language match)
     * 2. Primary document locale (`$locales[0]`)
     * 3. First non-empty entry in the array
     *
     * @param string|array<int, string|null>|null $value
     * @param array<int, string> $locales
     * @param array<int, string> $preferredLocales
     */
    public static function resolveLocalizedText(
        string|array|null $value,
        array $locales = [],
        array $preferredLocales = []
    ): string {
        if (is_string($value)) {
            return trim($value);
        }
        if (!is_array($value) || $value === []) {
            return '';
        }

        $normDoc = array_map(
            static fn($loc) => strtolower(trim((string) $loc)),
            array_values($locales)
        );
        $items = array_map(
            static fn($v) => is_string($v) ? trim($v) : '',
            array_values($value)
        );

        foreach ($preferredLocales as $rawPref) {
            $pref = strtolower(trim((string) $rawPref));
            if ($pref === '') {
                continue;
            }

            // 1. Exact BCP 47 match
            $exactIdx = array_search($pref, $normDoc, true);
            if ($exactIdx !== false && isset($items[$exactIdx]) && $items[$exactIdx] !== '') {
                return $items[$exactIdx];
            }

            // 2. Base language match (e.g. 'en-us' -> 'en')
            $base = explode('-', $pref, 2)[0];
            foreach ($normDoc as $idx => $docLoc) {
                $docBase = explode('-', $docLoc, 2)[0];
                if ($docBase === $base && isset($items[$idx]) && $items[$idx] !== '') {
                    return $items[$idx];
                }
            }
        }

        // 3. Primary document language (index 0)
        if ($items[0] !== '') {
            return $items[0];
        }

        // 4. First non-empty fallback
        foreach ($items as $entry) {
            if ($entry !== '') {
                return $entry;
            }
        }

        return '';
    }

    /**
     * Compacts a `LocalizedText` value according to v1.0 rules:
     * - Uses `""` instead of `null` for missing intermediate locales
     * - Trailing trim (removes trailing `""`)
     * - Collapses monolingual or identical-translation arrays into a plain string
     * - Returns `null` when completely empty
     *
     * @param string|array<int, string|null>|null $value
     * @param array<int, string> $locales
     * @return string|array<int, string>|null
     */
    public static function compactLocalizedText(string|array|null $value, array $locales = []): string|array|null
    {
        if (is_string($value)) {
            $trimmed = trim($value);
            return $trimmed !== '' ? $trimmed : null;
        }
        if (!is_array($value) || $value === []) {
            return null;
        }

        $cleaned = array_map(
            static fn($v) => is_string($v) ? trim($v) : '',
            array_values($value)
        );

        while ($cleaned !== [] && $cleaned[count($cleaned) - 1] === '') {
            array_pop($cleaned);
        }
        if ($cleaned === []) {
            return null;
        }

        if (count($locales) <= 1 || count($cleaned) === 1) {
            return $cleaned[0] !== '' ? $cleaned[0] : null;
        }

        $nonEmpty = array_filter($cleaned, static fn($s) => $s !== '');
        if ($nonEmpty !== []) {
            $allSame = true;
            foreach ($nonEmpty as $entry) {
                if ($entry !== $cleaned[0]) {
                    $allSame = false;
                    break;
                }
            }
            if ($allSame && $cleaned[0] !== '') {
                return $cleaned[0];
            }
        }

        return $cleaned;
    }

    /**
     * Finds all cast entries active at `$timestampMs` from a parsed `cdlk` document.
     *
     * @param array<string, mixed> $doc
     * @return array<int, array<string, mixed>>
     */
    public static function findActiveCastAt(array $doc, int $timestampMs): array
    {
        $cast = $doc['cast'] ?? null;
        $appearances = $doc['appearances'] ?? null;
        if (!is_array($cast) || !is_array($appearances)) {
            return [];
        }

        $castMap = [];
        foreach ($cast as $member) {
            if (is_array($member) && !empty($member['castId'])) {
                $castMap[(string) $member['castId']] = $member;
            }
        }

        $activeIds = [];
        foreach ($appearances as $app) {
            if (
                is_array($app) &&
                isset($app['startMs'], $app['endMs'], $app['castIds']) &&
                $timestampMs >= (int) $app['startMs'] &&
                $timestampMs <= (int) $app['endMs'] &&
                is_array($app['castIds'])
            ) {
                foreach ($app['castIds'] as $id) {
                    $activeIds[(string) $id] = true;
                }
            }
        }

        $result = [];
        foreach (array_keys($activeIds) as $id) {
            if (isset($castMap[$id])) {
                $result[] = $castMap[$id];
            }
        }
        return $result;
    }
}
