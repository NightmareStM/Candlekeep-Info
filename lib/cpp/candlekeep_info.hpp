// Candlekeep Info (`cdlk`) v1.0 — C++17 Header-Only Reference Library
//
// Zero external dependencies. Provides:
// - Automatic magic-bytes detection (JSON, GZIP, Zstd)
// - LocalizedText type (std::variant<std::string, std::vector<std::string>>)
// - BCP 47 fallback resolution & trailing-trim compaction helpers
// - X-Ray cast appearance lookup at a given timestamp in milliseconds

#pragma once

#include <algorithm>
#include <cctype>
#include <cstdint>
#include <optional>
#include <string>
#include <unordered_map>
#include <unordered_set>
#include <variant>
#include <vector>

namespace candlekeep {

enum class CdlkFormat {
    Unknown,
    Json,
    Gzip,
    Zstd
};

using LocalizedText = std::variant<std::string, std::vector<std::string>>;

struct TimeRange {
    int64_t startMs = 0;
    std::optional<int64_t> endMs;
    std::optional<LocalizedText> label;
    std::optional<LocalizedText> title;
    std::string thumbnail;
};

struct CastMember {
    std::string castId;
    std::optional<LocalizedText> actorName;
    std::optional<LocalizedText> characterName;
    std::string role;
    std::string imdbPersonId;
    std::string avatar;
    std::optional<LocalizedText> characterNote;
};

struct Appearance {
    int64_t startMs = 0;
    int64_t endMs = 0;
    std::vector<std::string> castIds;
    std::optional<LocalizedText> sceneNote;
};

struct Document {
    std::string schemaVersion = "1.0";
    std::vector<std::string> locales;
    std::string contentType;
    std::string imdbId;
    std::optional<int> tmdbId;
    std::optional<int> tvdbId;
    std::optional<int> anilistId;
    std::optional<int> malId;
    std::optional<LocalizedText> title;
    std::string originalTitle;
    std::optional<LocalizedText> seriesTitle;
    std::optional<int> seasonNumber;
    std::optional<int> episodeNumber;
    std::optional<int> absoluteEpisodeNumber;
    std::vector<CastMember> cast;
    std::vector<Appearance> appearances;
};

inline std::string toLowerTrimmed(const std::string& input) {
    size_t start = 0;
    while (start < input.size() && std::isspace(static_cast<unsigned char>(input[start]))) ++start;
    size_t end = input.size();
    while (end > start && std::isspace(static_cast<unsigned char>(input[end - 1]))) --end;
    std::string out = input.substr(start, end - start);
    std::transform(out.begin(), out.end(), out.begin(),
                   [](unsigned char c) { return static_cast<char>(std::tolower(c)); });
    return out;
}

inline std::string baseLocale(const std::string& normalized) {
    const auto dash = normalized.find('-');
    return dash == std::string::npos ? normalized : normalized.substr(0, dash);
}

inline CdlkFormat detectFormat(const uint8_t* data, size_t size) {
    if (!data || size < 2) return CdlkFormat::Unknown;
    if (data[0] == 0x1F && data[1] == 0x8B) return CdlkFormat::Gzip;
    if (size >= 4 && data[0] == 0x28 && data[1] == 0xB5 && data[2] == 0x2F && data[3] == 0xFD) {
        return CdlkFormat::Zstd;
    }
    const size_t limit = std::min<size_t>(size, 64);
    for (size_t i = 0; i < limit; ++i) {
        if (!std::isspace(data[i])) {
            return data[i] == '{' ? CdlkFormat::Json : CdlkFormat::Unknown;
        }
    }
    return CdlkFormat::Unknown;
}

inline std::string resolveLocalizedText(
    const LocalizedText& value,
    const std::vector<std::string>& docLocales,
    const std::vector<std::string>& preferredLocales = {}
) {
    if (std::holds_alternative<std::string>(value)) {
        return std::get<std::string>(value);
    }

    const auto& vec = std::get<std::vector<std::string>>(value);
    if (vec.empty()) return "";

    std::vector<std::string> normDoc;
    normDoc.reserve(docLocales.size());
    for (const auto& loc : docLocales) normDoc.push_back(toLowerTrimmed(loc));

    for (const auto& rawPref : preferredLocales) {
        const std::string pref = toLowerTrimmed(rawPref);
        if (pref.empty()) continue;

        for (size_t i = 0; i < normDoc.size() && i < vec.size(); ++i) {
            if (normDoc[i] == pref && !vec[i].empty()) return vec[i];
        }

        const std::string base = baseLocale(pref);
        for (size_t i = 0; i < normDoc.size() && i < vec.size(); ++i) {
            if (baseLocale(normDoc[i]) == base && !vec[i].empty()) return vec[i];
        }
    }

    if (!vec[0].empty()) return vec[0];
    for (const auto& entry : vec) {
        if (!entry.empty()) return entry;
    }
    return "";
}

inline std::optional<LocalizedText> compactLocalizedText(
    const std::vector<std::string>& values,
    const std::vector<std::string>& docLocales = {}
) {
    std::vector<std::string> cleaned = values;
    while (!cleaned.empty() && cleaned.back().empty()) {
        cleaned.pop_back();
    }
    if (cleaned.empty()) return std::nullopt;
    if (docLocales.size() <= 1 || cleaned.size() == 1) {
        return cleaned[0].empty() ? std::nullopt : std::optional<LocalizedText>(cleaned[0]);
    }

    bool allSame = true;
    for (const auto& s : cleaned) {
        if (!s.empty() && s != cleaned[0]) {
            allSame = false;
            break;
        }
    }
    if (allSame && !cleaned[0].empty()) {
        return LocalizedText(cleaned[0]);
    }
    return LocalizedText(cleaned);
}

inline std::vector<CastMember> findActiveCastAt(const Document& doc, int64_t timestampMs) {
    std::unordered_map<std::string, const CastMember*> map;
    for (const auto& c : doc.cast) {
        if (!c.castId.empty()) map[c.castId] = &c;
    }

    std::unordered_set<std::string> active;
    for (const auto& app : doc.appearances) {
        if (timestampMs >= app.startMs && timestampMs <= app.endMs) {
            for (const auto& id : app.castIds) active.insert(id);
        }
    }

    std::vector<CastMember> result;
    result.reserve(active.size());
    for (const auto& id : active) {
        auto it = map.find(id);
        if (it != map.end()) result.push_back(*it->second);
    }
    return result;
}

} // namespace candlekeep
