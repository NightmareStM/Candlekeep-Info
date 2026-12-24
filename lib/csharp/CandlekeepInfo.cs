// Candlekeep Info (`cdlk`) v1.0 — C# All-in-One Reference Library (.NET 6+)
//
// Features:
// - Automatic magic-bytes detection (plain JSON UTF-8, GZIP, Zstd)
// - Built-in GZIP compression / decompression via System.IO.Compression
// - LocalizedText resolution (exact BCP 47 -> base language -> locales[0] -> first non-empty)
// - LocalizedText compaction (empty string skips, trailing trim, monolingual collapse)
// - Strongly typed camelCase schema models & X-Ray timestamp lookup
//
// Zero external NuGet dependencies required.

using System;
using System.Collections.Generic;
using System.IO;
using System.IO.Compression;
using System.Linq;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;

namespace Candlekeep.Metadata;

public enum CdlkFormat
{
    Unknown,
    Json,
    Gzip,
    Zstd
}

public sealed class CdlkTimeRange
{
    [JsonPropertyName("startMs")] public long StartMs { get; set; }
    [JsonPropertyName("endMs")] public long? EndMs { get; set; }
    [JsonPropertyName("label")] public JsonElement? Label { get; set; }
    [JsonPropertyName("title")] public JsonElement? Title { get; set; }
    [JsonPropertyName("thumbnail")] public string? Thumbnail { get; set; }
}

public sealed class CdlkMarkers
{
    [JsonPropertyName("recap")] public CdlkTimeRange? Recap { get; set; }
    [JsonPropertyName("intro")] public CdlkTimeRange? Intro { get; set; }
    [JsonPropertyName("outro")] public CdlkTimeRange? Outro { get; set; }
    [JsonPropertyName("credits")] public CdlkTimeRange? Credits { get; set; }
    [JsonPropertyName("postCreditsScenes")] public List<CdlkTimeRange>? PostCreditsScenes { get; set; }
    [JsonPropertyName("chapters")] public List<CdlkTimeRange>? Chapters { get; set; }
}

public sealed class CdlkCastMember
{
    [JsonPropertyName("castId")] public string CastId { get; set; } = string.Empty;
    [JsonPropertyName("actorName")] public JsonElement? ActorName { get; set; }
    [JsonPropertyName("characterName")] public JsonElement? CharacterName { get; set; }
    [JsonPropertyName("role")] public string? Role { get; set; }
    [JsonPropertyName("imdbPersonId")] public string? ImdbPersonId { get; set; }
    [JsonPropertyName("avatar")] public string? Avatar { get; set; }
    [JsonPropertyName("characterNote")] public JsonElement? CharacterNote { get; set; }
}

public sealed class CdlkAppearance
{
    [JsonPropertyName("startMs")] public long StartMs { get; set; }
    [JsonPropertyName("endMs")] public long EndMs { get; set; }
    [JsonPropertyName("castIds")] public List<string> CastIds { get; set; } = new();
    [JsonPropertyName("sceneNote")] public JsonElement? SceneNote { get; set; }
}

public sealed class CdlkDocument
{
    [JsonPropertyName("schemaVersion")] public string SchemaVersion { get; set; } = "1.0";
    [JsonPropertyName("locales")] public List<string>? Locales { get; set; }
    [JsonPropertyName("contentType")] public string? ContentType { get; set; }
    [JsonPropertyName("imdbId")] public string? ImdbId { get; set; }
    [JsonPropertyName("tmdbId")] public int? TmdbId { get; set; }
    [JsonPropertyName("tvdbId")] public int? TvdbId { get; set; }
    [JsonPropertyName("anilistId")] public int? AnilistId { get; set; }
    [JsonPropertyName("malId")] public int? MalId { get; set; }
    [JsonPropertyName("title")] public JsonElement? Title { get; set; }
    [JsonPropertyName("originalTitle")] public string? OriginalTitle { get; set; }
    [JsonPropertyName("seriesTitle")] public JsonElement? SeriesTitle { get; set; }
    [JsonPropertyName("seasonNumber")] public int? SeasonNumber { get; set; }
    [JsonPropertyName("episodeNumber")] public int? EpisodeNumber { get; set; }
    [JsonPropertyName("absoluteEpisodeNumber")] public int? AbsoluteEpisodeNumber { get; set; }
    [JsonPropertyName("sortTitle")] public string? SortTitle { get; set; }
    [JsonPropertyName("releaseYear")] public int? ReleaseYear { get; set; }
    [JsonPropertyName("releaseDate")] public string? ReleaseDate { get; set; }
    [JsonPropertyName("ageRating")] public string? AgeRating { get; set; }
    [JsonPropertyName("originalLanguage")] public string? OriginalLanguage { get; set; }
    [JsonPropertyName("genres")] public List<string>? Genres { get; set; }
    [JsonPropertyName("tags")] public List<string>? Tags { get; set; }
    [JsonPropertyName("tagline")] public JsonElement? Tagline { get; set; }
    [JsonPropertyName("synopsis")] public JsonElement? Synopsis { get; set; }
    [JsonPropertyName("episodeSynopsis")] public JsonElement? EpisodeSynopsis { get; set; }
    [JsonPropertyName("productionCompany")] public string? ProductionCompany { get; set; }
    [JsonPropertyName("productionUrl")] public string? ProductionUrl { get; set; }
    [JsonPropertyName("officialUrl")] public string? OfficialUrl { get; set; }
    [JsonPropertyName("suggestedCollection")] public JsonElement? SuggestedCollection { get; set; }
    [JsonPropertyName("poster")] public string? Poster { get; set; }
    [JsonPropertyName("backdrop")] public string? Backdrop { get; set; }
    [JsonPropertyName("clearLogo")] public string? ClearLogo { get; set; }
    [JsonPropertyName("markers")] public CdlkMarkers? Markers { get; set; }
    [JsonPropertyName("cast")] public List<CdlkCastMember>? Cast { get; set; }
    [JsonPropertyName("appearances")] public List<CdlkAppearance>? Appearances { get; set; }
}

public static class CandlekeepInfo
{
    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull,
        PropertyNameCaseInsensitive = true
    };

    public static CdlkFormat DetectFormat(ReadOnlySpan<byte> data)
    {
        if (data.Length < 2) return CdlkFormat.Unknown;
        if (data[0] == 0x1F && data[1] == 0x8B) return CdlkFormat.Gzip;
        if (data.Length >= 4 && data[0] == 0x28 && data[1] == 0xB5 && data[2] == 0x2F && data[3] == 0xFD)
            return CdlkFormat.Zstd;

        var headLen = Math.Min(data.Length, 64);
        var head = Encoding.UTF8.GetString(data[..headLen]).TrimStart();
        return head.StartsWith('{') ? CdlkFormat.Json : CdlkFormat.Unknown;
    }

    public static CdlkDocument? Decode(byte[] data, Func<byte[], byte[]>? zstdDecompress = null)
    {
        var format = DetectFormat(data);
        byte[] jsonBytes = format switch
        {
            CdlkFormat.Json => data,
            CdlkFormat.Gzip => DecompressGzip(data),
            CdlkFormat.Zstd when zstdDecompress != null => zstdDecompress(data),
            CdlkFormat.Zstd => throw new NotSupportedException("Zstd payload detected; supply a zstdDecompress callback."),
            _ => Array.Empty<byte>()
        };

        if (jsonBytes.Length == 0) return null;
        return JsonSerializer.Deserialize<CdlkDocument>(jsonBytes, JsonOptions);
    }

    public static byte[] Encode(CdlkDocument document, bool gzip = false, bool pretty = false)
    {
        var options = new JsonSerializerOptions(JsonOptions) { WriteIndented = pretty };
        var jsonBytes = JsonSerializer.SerializeToUtf8Bytes(document, options);
        return gzip ? CompressGzip(jsonBytes) : jsonBytes;
    }

    public static string ResolveLocalizedText(
        JsonElement? value,
        IReadOnlyList<string>? locales,
        IReadOnlyList<string>? preferredLocales = null)
    {
        if (!value.HasValue) return string.Empty;
        var el = value.Value;

        if (el.ValueKind == JsonValueKind.String)
            return el.GetString()?.Trim() ?? string.Empty;

        if (el.ValueKind != JsonValueKind.Array || el.GetArrayLength() == 0)
            return string.Empty;

        var items = new string[el.GetArrayLength()];
        for (int i = 0; i < items.Length; i++)
        {
            var entry = el[i];
            items[i] = entry.ValueKind == JsonValueKind.String ? entry.GetString()?.Trim() ?? "" : "";
        }

        var docLocales = locales?.Select(l => l.Trim().ToLowerInvariant()).ToList() ?? new List<string>();
        if (preferredLocales != null)
        {
            foreach (var rawPref in preferredLocales)
            {
                var pref = rawPref.Trim().ToLowerInvariant();
                if (string.IsNullOrEmpty(pref)) continue;

                var exact = docLocales.IndexOf(pref);
                if (exact >= 0 && exact < items.Length && !string.IsNullOrEmpty(items[exact]))
                    return items[exact];

                var baseCode = pref.Split('-')[0];
                var baseIdx = docLocales.FindIndex(l => l.Split('-')[0] == baseCode);
                if (baseIdx >= 0 && baseIdx < items.Length && !string.IsNullOrEmpty(items[baseIdx]))
                    return items[baseIdx];
            }
        }

        if (!string.IsNullOrEmpty(items[0])) return items[0];
        return items.FirstOrDefault(s => !string.IsNullOrEmpty(s)) ?? string.Empty;
    }

    public static object? CompactLocalizedText(IReadOnlyList<string?>? values, IReadOnlyList<string>? locales = null)
    {
        if (values == null || values.Count == 0) return null;
        var cleaned = values.Select(v => v?.Trim() ?? "").ToList();
        while (cleaned.Count > 0 && cleaned[^1].Length == 0)
            cleaned.RemoveAt(cleaned.Count - 1);

        if (cleaned.Count == 0) return null;
        if ((locales?.Count ?? 0) <= 1 || cleaned.Count == 1)
            return cleaned[0].Length > 0 ? cleaned[0] : null;

        var nonEmpty = cleaned.Where(s => s.Length > 0).ToList();
        if (nonEmpty.Count > 0 && nonEmpty.All(s => s == cleaned[0]))
            return cleaned[0];

        return cleaned;
    }

    public static List<CdlkCastMember> FindActiveCastAt(CdlkDocument doc, long timestampMs)
    {
        if (doc.Cast == null || doc.Appearances == null) return new List<CdlkCastMember>();
        var castMap = doc.Cast
            .Where(c => !string.IsNullOrEmpty(c.CastId))
            .ToDictionary(c => c.CastId, c => c);

        var activeIds = new HashSet<string>();
        foreach (var app in doc.Appearances)
        {
            if (timestampMs >= app.StartMs && timestampMs <= app.EndMs)
            {
                foreach (var id in app.CastIds)
                    activeIds.Add(id);
            }
        }

        return activeIds
            .Where(id => castMap.ContainsKey(id))
            .Select(id => castMap[id])
            .ToList();
    }

    private static byte[] DecompressGzip(byte[] data)
    {
        using var input = new MemoryStream(data);
        using var gz = new GZipStream(input, CompressionMode.Decompress);
        using var output = new MemoryStream();
        gz.CopyTo(output);
        return output.ToArray();
    }

    private static byte[] CompressGzip(byte[] data)
    {
        using var output = new MemoryStream();
        using (var gz = new GZipStream(output, CompressionLevel.Optimal, leaveOpen: true))
        {
            gz.Write(data, 0, data.Length);
        }
        return output.ToArray();
    }
}
