// Candlekeep Info (`cdlk`) v1.0 — Java All-in-One Reference Library (Java 11+)
//
// Zero external dependencies. Provides:
// - Automatic magic-bytes detection (JSON UTF-8, GZIP, Zstd)
// - Built-in GZIP compression / decompression
// - LocalizedText fallback resolution & compaction helpers
// - Schema models & X-Ray timestamp lookup

package com.candlekeep.metadata;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.zip.GZIPInputStream;
import java.util.zip.GZIPOutputStream;

public final class CandlekeepInfo {

    public enum Format {
        UNKNOWN,
        JSON,
        GZIP,
        ZSTD
    }

    public static final class CastMember {
        public String castId;
        public Object actorName;
        public Object characterName;
        public String role;
        public String imdbPersonId;
        public String avatar;
        public Object characterNote;
    }

    public static final class Appearance {
        public long startMs;
        public long endMs;
        public List<String> castIds = new ArrayList<>();
        public Object sceneNote;
    }

    private CandlekeepInfo() {}

    public static Format detectFormat(byte[] data) {
        if (data == null || data.length < 2) return Format.UNKNOWN;
        if ((data[0] & 0xFF) == 0x1F && (data[1] & 0xFF) == 0x8B) return Format.GZIP;
        if (data.length >= 4
                && (data[0] & 0xFF) == 0x28
                && (data[1] & 0xFF) == 0xB5
                && (data[2] & 0xFF) == 0x2F
                && (data[3] & 0xFF) == 0xFD) {
            return Format.ZSTD;
        }
        int len = Math.min(data.length, 64);
        String head = new String(data, 0, len, StandardCharsets.UTF_8).stripLeading();
        return head.startsWith("{") ? Format.JSON : Format.UNKNOWN;
    }

    public static String decodeToJson(byte[] data) throws IOException {
        Format format = detectFormat(data);
        switch (format) {
            case JSON:
                return new String(data, StandardCharsets.UTF_8);
            case GZIP:
                return new String(decompressGzip(data), StandardCharsets.UTF_8);
            case ZSTD:
                throw new UnsupportedOperationException(
                    "Zstd payload detected; decompress with a Zstd library first."
                );
            default:
                return null;
        }
    }

    public static byte[] encodeJson(String json, boolean gzip) throws IOException {
        byte[] raw = json.getBytes(StandardCharsets.UTF_8);
        return gzip ? compressGzip(raw) : raw;
    }

    public static String resolveLocalizedText(
            Object value,
            List<String> docLocales,
            List<String> preferredLocales) {
        if (value == null) return "";
        if (value instanceof String) return ((String) value).trim();
        if (!(value instanceof List<?>)) return "";

        List<?> rawList = (List<?>) value;
        if (rawList.isEmpty()) return "";

        List<String> items = new ArrayList<>(rawList.size());
        for (Object entry : rawList) {
            items.add(entry instanceof String ? ((String) entry).trim() : "");
        }

        List<String> normDoc = new ArrayList<>();
        if (docLocales != null) {
            for (String loc : docLocales) {
                normDoc.add(loc == null ? "" : loc.trim().toLowerCase(Locale.ROOT));
            }
        }

        if (preferredLocales != null) {
            for (String rawPref : preferredLocales) {
                if (rawPref == null) continue;
                String pref = rawPref.trim().toLowerCase(Locale.ROOT);
                if (pref.isEmpty()) continue;

                // 1. Exact BCP 47 match
                int exact = normDoc.indexOf(pref);
                if (exact >= 0 && exact < items.size() && !items.get(exact).isEmpty()) {
                    return items.get(exact);
                }

                // 2. Base language match
                String base = pref.split("-")[0];
                for (int i = 0; i < normDoc.size() && i < items.size(); i++) {
                    String docBase = normDoc.get(i).split("-")[0];
                    if (docBase.equals(base) && !items.get(i).isEmpty()) {
                        return items.get(i);
                    }
                }
            }
        }

        if (!items.get(0).isEmpty()) return items.get(0);
        for (String s : items) {
            if (!s.isEmpty()) return s;
        }
        return "";
    }

    public static Object compactLocalizedText(List<String> values, List<String> docLocales) {
        if (values == null || values.isEmpty()) return null;
        List<String> cleaned = new ArrayList<>(values.size());
        for (String v : values) cleaned.add(v == null ? "" : v.trim());

        while (!cleaned.isEmpty() && cleaned.get(cleaned.size() - 1).isEmpty()) {
            cleaned.remove(cleaned.size() - 1);
        }
        if (cleaned.isEmpty()) return null;

        if ((docLocales == null || docLocales.size() <= 1) || cleaned.size() == 1) {
            return cleaned.get(0).isEmpty() ? null : cleaned.get(0);
        }

        boolean allSame = true;
        for (String s : cleaned) {
            if (!s.isEmpty() && !s.equals(cleaned.get(0))) {
                allSame = false;
                break;
            }
        }
        if (allSame && !cleaned.get(0).isEmpty()) {
            return cleaned.get(0);
        }
        return cleaned;
    }

    public static List<CastMember> findActiveCastAt(
            List<CastMember> cast,
            List<Appearance> appearances,
            long timestampMs) {
        List<CastMember> result = new ArrayList<>();
        if (cast == null || appearances == null) return result;

        Map<String, CastMember> castMap = new HashMap<>();
        for (CastMember member : cast) {
            if (member != null && member.castId != null) {
                castMap.put(member.castId, member);
            }
        }

        Set<String> activeIds = new HashSet<>();
        for (Appearance app : appearances) {
            if (app != null && timestampMs >= app.startMs && timestampMs <= app.endMs && app.castIds != null) {
                activeIds.addAll(app.castIds);
            }
        }

        for (String id : activeIds) {
            CastMember m = castMap.get(id);
            if (m != null) result.add(m);
        }
        return result;
    }

    private static byte[] decompressGzip(byte[] data) throws IOException {
        try (GZIPInputStream gis = new GZIPInputStream(new ByteArrayInputStream(data));
             ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            byte[] buf = new byte[4096];
            int n;
            while ((n = gis.read(buf)) != -1) out.write(buf, 0, n);
            return out.toByteArray();
        }
    }

    private static byte[] compressGzip(byte[] data) throws IOException {
        try (ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            try (GZIPOutputStream gos = new GZIPOutputStream(out)) {
                gos.write(data);
            }
            return out.toByteArray();
        }
    }
}
