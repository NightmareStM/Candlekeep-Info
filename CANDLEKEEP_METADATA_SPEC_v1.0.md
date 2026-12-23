# Candlekeep Metadata Specification v1.0 (`cdlk`)

> **Languages:** **English** · [Italiano (it-IT)](./CANDLEKEEP_METADATA_SPEC_v1.0_it-IT.md)  
> Official specification and reference libraries on GitHub: https://github.com/NightmareStM/Candlekeep-Info

**Candlekeep Metadata (`cdlk`)** is an open, self-describing, *transport-agnostic*, **strict `camelCase`** metadata format designed for local video files (movies, TV series, anime, OVAs, and specials). It enables media players and libraries to provide a rich streaming-style experience — including **playback markers** (*Skip Intro/Recap/Credits*, *post-credits* scenes, chapters), **timestamp-synced X-Ray**, and **compact multi-language support** — eliminating the need for heuristic filename parsing.

---

## 1. Architecture & Storage (Transport-Agnostic)

A `cdlk` document is always a single UTF-8 JSON object with `"schemaVersion": "1.0"`.

### Distribution Modes
1. **External sidecar (`.info.cdlk`)**: a file placed alongside the video with the same base name (e.g. `Episode01.mkv` → `Episode01.info.cdlk`). Ideal for editing and sharing without remuxing large video files.
2. **Embedded inside the video container**:
   * **MKV (Matroska)**: as attachment `candlekeep.cdlk` (MIME `application/json` or compressed).
   * **MP4 (ISO BMFF)**: inside the `udta`/`meta` box (custom tag `cdlk`).

### Automatic Compression Detection (Magic Bytes)
Decoders automatically detect the payload format from the leading bytes without requiring different file extensions:
- `{` (`0x7B`): Plain UTF-8 JSON
- `1F 8B`: GZIP
- `28 B5 2F FD`: Zstandard (Zstd)

---

## 2. Compact Multi-Language Support: *Indexed Locales + Polymorphic Tuple*

To support anywhere from 1 to all languages worldwide without repeating language keys (`"en"`, `"it"`, `"ja"`, ...) in every field:

1. **Central root declaration (`locales`)**:
   ```json
   "locales": ["en", "it", "ja"]
   ```
   If `locales` is omitted or contains only 1 element (e.g. `["en"]`), the document is treated as monolingual.
2. **Polymorphic `LocalizedText` type (`string | (string | null)[]`)**:
   - **Plain `string`**: automatically maps to `locales[0]` (zero overhead for monolingual files or invariant proper nouns such as most actor names).
   - **Positional array**: element `i` corresponds to language `locales[i]`.
3. **Compaction rules for tools and exporters**:
   - Use `""` (empty string, 2 characters shorter than `null`) to skip an untranslated intermediate language (e.g. `["English Title", "", "原題"]`). Readers still accept both `""` and `null`.
   - **Trailing trim**: always omit trailing `""`/`null` values (if `locales` lists 5 languages but only the first 2 are present, the array length must be 2).
   - **Monolingual collapse**: if the document is monolingual (`locales` absent or length 1) or all non-empty translations match the first one, always serialize as a plain `string` rather than an array.
   - **Omit empty properties**: if a property is completely empty (`""`, `[]`, `{}`), omit the key from the JSON entirely.
4. **Runtime resolution (Fallback Chain)**:
   1. User's preferred language (exact BCP 47 match, e.g. `en-US`, then base language match, e.g. `en`).
   2. Primary document language (`locales[0]`).
   3. First non-empty value available in the array.

---

## 3. Complete Data Schema (`camelCase`)

| Field | Type | Req. | Description |
| :--- | :--- | :---: | :--- |
| `schemaVersion` | `string` | Yes | Always `"1.0"` |
| `locales` | `string[]` | No | Ordered BCP 47 codes (e.g. `["en", "it", "ja"]`) |
| `contentType` | `"movie" \| "episode" \| "ova" \| "special"` | No | Type of media item |
| `imdbId`, `tmdbId`, `tvdbId`, `anilistId`, `malId` | `string` / `number` | No | External identifiers (used as reliable *anchors*) |
| `title` | `LocalizedText` | No | Movie or episode title |
| `originalTitle` | `string` | No | Unique original title (never duplicated per locale) |
| `seriesTitle` | `LocalizedText` | No | Parent series title (for episodes) |
| `seasonNumber`, `episodeNumber`, `absoluteEpisodeNumber` | `number` | No | Episode numbering |
| `sortTitle` | `string` | No | Title used for alphabetical sorting |
| `releaseYear`, `releaseDate` | `number` / `string` | No | Release year and ISO 8601 date (`YYYY-MM-DD`) |
| `ageRating`, `originalLanguage` | `string` | No | Age rating (e.g. `"TV-MA"`) and original language code |
| `genres` | `string[]` | No | Short canonical English codes (`"action"`, `"scifi"`, `"fantasy"`, `"drama"`, `"comedy"`, `"anime"`, ...) |
| `tags` | `string[]` | No | Freeform tags/keywords |
| `tagline`, `synopsis`, `episodeSynopsis` | `LocalizedText` | No | Tagline and full descriptions |
| `productionCompany`, `productionUrl`, `officialUrl` | `string` | No | Studio name and official URLs |
| `suggestedCollection`, `collections` | `LocalizedText` / `LocalizedText[]` | No | Franchise or collection grouping |
| `poster`, `backdrop`, `clearLogo` | `string` | No | Visual assets (data URI, `attach://...`, URL, or local path) |
| `markers` | `object` | No | Ranges in **ms**: `recap`, `intro`, `outro`, `credits`, `postCreditsScenes[]`, `chapters[]` (`title` is `LocalizedText`) |
| `cast` | `array` | No | `{ castId, actorName?, characterName?, role?, imdbPersonId?, avatar?, characterNote? }` (`role`: `"main" \| "supporting" \| "guest" \| "voice" \| "cameo"`) |
| `appearances` | `array` | No | `{ startMs, endMs, castIds: string[], sceneNote?: LocalizedText }` |

---

## 4. Image & X-Ray Avatar Guidelines

### Inclusion Modes
- **Embedded Base64 Data URI** (e.g. `data:image/jxl;base64,...` or `data:image/webp;base64,...`): maximum offline portability in a single `.info.cdlk` file, at a modest payload size increase.
- **Internal MKV attachment reference (`attach://...`)** (e.g. `attach://cast01.jxl` or `attach://poster.webp`): keeps the JSON tiny by storing binary image assets inside Matroska attachments.
- **HTTPS URL or relative local path**: zero JSON overhead; requires network access or sidecar files.

### Recommended Dimensions
- **X-Ray Cast Avatars / Portraits**: **`128x128`** or **`160x160` px** (1:1 aspect ratio or face-centered crop), balancing overlay sharpness and compact file size.

### Preferred Format Cascade
1. **JPEG XL (`jxl`)** — best overall quality-to-size ratio.
2. **WebP (`webp`)** — excellent compression and broad native browser/Electron support.
3. **JPEG (`jpg`)** — universal compatibility for photographs and portraits.
4. **PNG (`png`)** — reserved for transparent logos (`clearLogo`) or when lossless transparency is required.

*Compliant readers should accept all four formats (including `data:image/jxl;base64,...` and `attach://...`) with a clean fallback if a local decoder does not support an optional format.*

---

## 5. Practical Examples

### A. Compact Monolingual Example (`locales: ["en"]`)
```json
{
  "schemaVersion": "1.0",
  "locales": ["en"],
  "contentType": "movie",
  "imdbId": "tt0133093",
  "title": "The Matrix",
  "originalTitle": "The Matrix",
  "releaseYear": 1999,
  "genres": ["action", "scifi"],
  "tagline": "Welcome to the real world.",
  "synopsis": "A computer hacker learns the truth behind simulated reality.",
  "markers": {
    "credits": { "startMs": 7320000, "endMs": 8178000 }
  },
  "cast": [
    {
      "castId": "cast01",
      "actorName": "Keanu Reeves",
      "characterName": "Neo",
      "role": "main",
      "avatar": "data:image/webp;base64,..."
    }
  ],
  "appearances": [
    {
      "startMs": 125000,
      "endMs": 240000,
      "castIds": ["cast01"],
      "sceneNote": "Waking up at the computer terminal"
    }
  ]
}
```

### B. Multi-Language Example (`locales: ["en", "it", "ja"]`)
```json
{
  "schemaVersion": "1.0",
  "locales": ["en", "it", "ja"],
  "contentType": "episode",
  "anilistId": 16498,
  "title": ["To You, in 2000 Years", "A te, 2000 anni dopo", "二千年後の君へ"],
  "seriesTitle": ["Attack on Titan", "L'attacco dei giganti", "進撃の巨人"],
  "seasonNumber": 1,
  "episodeNumber": 1,
  "absoluteEpisodeNumber": 1,
  "genres": ["action", "drama", "fantasy", "anime"],
  "synopsis": ["Humanity lives behind three giant walls.", "L'umanità vive protetta da tre mura."],
  "markers": {
    "intro": { "startMs": 92000, "endMs": 182000 },
    "outro": { "startMs": 1320000, "endMs": 1410000 },
    "chapters": [
      { "startMs": 0, "title": ["Prologue", "Prologo", "プロローグ"] }
    ]
  },
  "cast": [
    {
      "castId": "cast01",
      "actorName": ["Yuki Kaji", "Yuki Kaji", "梶裕貴"],
      "characterName": ["Eren Yeager", "Eren Jaeger", "エレン・イェーガー"],
      "role": "voice",
      "avatar": "attach://cast01.jxl"
    }
  ]
}
```

### C. Minimal Anchor File (External IDs Only)
```json
{
  "schemaVersion": "1.0",
  "contentType": "movie",
  "imdbId": "tt1375666",
  "cast": [
    { "castId": "cast01", "imdbPersonId": "nm0000138" }
  ]
}
```

---

## 6. Recommended Workflow & CLI Embedding

- **During editing and quick sharing**: use the `<videoName>.info.cdlk` sidecar (plain JSON while editing, GZIP/Zstd compressed when archiving with many avatars).
- **Final container distribution**:
  - **MKV (`mkvmerge`)**:
    ```bash
    mkvmerge -o output.mkv input.mkv --attachment-name candlekeep.cdlk --attachment-mime-type application/json --attach-file movie.info.cdlk
    ```
  - **MP4 (`ffmpeg`)**:
    ```bash
    ffmpeg -i input.mp4 -c copy -metadata cdlk="$(cat movie.info.cdlk)" output.mp4
    ```
- **`.nfo` interoperability**: Candlekeep imports `.nfo` (Kodi/Jellyfin/Emby) read-only as a fallback and exports `.nfo` using the primary language without discarding additional translations stored in the database.
