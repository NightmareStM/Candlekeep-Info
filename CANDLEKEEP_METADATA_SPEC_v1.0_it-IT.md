# Candlekeep Metadata Specification v1.0 (`cdlk`)

> **Lingue:** [English](./CANDLEKEEP_METADATA_SPEC_v1.0.md) · **Italiano (it-IT)**  
> Specifica ufficiale e librerie di riferimento pubblicate su GitHub: https://github.com/NightmareStM/Candlekeep-Info

**Candlekeep Metadata (`cdlk`)** è un formato di metadati aperto, autodescrittivo, *transport-agnostic* e in **strict `camelCase`** progettato per file video locali (film, serie TV, anime, OVA e speciali). Permette ai player e alle librerie multimediali di offrire un'esperienza ricca stile piattaforma streaming — inclusi **marker di riproduzione** (*Skip Intro/Recap/Credits*, scene *post-credits*, capitoli), **X-Ray sincronizzato ai timestamp** e **supporto multilingua compatto** — azzerando la dipendenza dal parsing euristico dei nomi file.

---

## 1. Architettura & Storage (Transport-Agnostic)

Un documento `cdlk` è sempre un singolo oggetto JSON UTF-8 con `"schemaVersion": "1.0"`.

### Modalità di distribuzione
1. **Sidecar esterno (`.info.cdlk`)**: file affiancato al video con lo stesso nome base (es. `Episodio01.mkv` → `Episodio01.info.cdlk`). Ideale in fase di editing/condivisione senza remuxare file pesanti.
2. **Embeddato nel container video**:
   * **MKV (Matroska)**: come allegato `candlekeep.cdlk` (MIME `application/json` o compresso).
   * **MP4 (ISO BMFF)**: dentro il box `udta`/`meta` (tag custom `cdlk`).

### Compressione automatica (Magic Bytes)
Il decoder rileva automaticamente il formato dai primi byte senza richiedere estensioni diverse:
- `{` (`0x7B`): JSON UTF-8 plain
- `1F 8B`: GZIP
- `28 B5 2F FD`: Zstandard (Zstd)

---

## 2. Supporto Multilingua Compatto: *Indexed Locales + Polymorphic Tuple*

Per supportare da 1 fino a tutte le lingue del mondo senza ripetere chiavi lingua (`"it"`, `"en"`, `"ja"`, ...) in ogni campo:

1. **Dichiarazione centrale in root (`locales`)**:
   ```json
   "locales": ["it", "en", "ja"]
   ```
   Se `locales` è omesso o contiene 1 solo elemento (es. `["it"]`), il documento è trattato come monolingua.
2. **Tipo polimorfico `LocalizedText` (`string | (string | null)[]`)**:
   - **`string` semplice**: corrisponde automaticamente a `locales[0]` (zero overhead per file monolingua o nomi propri invarianti come molti attori).
   - **Array posizionale**: l'elemento `i` corrisponde alla lingua `locales[i]`.
3. **Regole di compattazione per tool ed exporter**:
   - Usare `""` (stringa vuota, 2 caratteri in meno rispetto a `null`) per saltare una lingua intermedia non tradotta (es. `["Titolo IT", "", "原題"]`). I reader accettano comunque sia `""` che `null`.
   - **Trailing trim**: omettere sempre i `""`/`null` finali (se `locales` ha 5 lingue ma solo le prime 2 sono presenti, l'array ha lunghezza 2).
   - **Collasso monolingua**: se il documento è monolingua (`locales` assente o con 1 elemento) o se tutte le traduzioni non vuote coincidono con la prima, serializzare sempre come semplice `string` (non array).
   - **Omissione campi vuoti**: se una proprietà è totalmente vuota (`""`, `[]`, `{}`), omettere direttamente la proprietà dal JSON.
4. **Risoluzione a runtime (Fallback Chain)**:
   1. Lingua preferita dell'utente (match esatto BCP 47, es. `en-US`, poi match sulla lingua base es. `en`).
   2. Lingua primaria del file (`locales[0]`).
   3. Primo valore non-null disponibile nell'array.

---

## 3. Schema Dati Completo (`camelCase`)

| Campo | Tipo | Obblig. | Descrizione |
| :--- | :--- | :---: | :--- |
| `schemaVersion` | `string` | Sì | Sempre `"1.0"` |
| `locales` | `string[]` | No | Codici BCP 47 ordinati (es. `["it", "en", "ja"]`) |
| `contentType` | `"movie" \| "episode" \| "ova" \| "special"` | No | Tipologia del contenuto |
| `imdbId`, `tmdbId`, `tvdbId`, `anilistId`, `malId` | `string` / `number` | No | Identificativi esterni (usati come *anchor* sicura) |
| `title` | `LocalizedText` | No | Titolo del film o dell'episodio |
| `originalTitle` | `string` | No | Titolo originale unico (non duplicato per lingua) |
| `seriesTitle` | `LocalizedText` | No | Titolo della serie (per episodi) |
| `seasonNumber`, `episodeNumber`, `absoluteEpisodeNumber` | `number` | No | Numerazione episodio |
| `sortTitle` | `string` | No | Titolo per ordinamento alfabetico |
| `releaseYear`, `releaseDate` | `number` / `string` | No | Anno e data ISO 8601 (`YYYY-MM-DD`) |
| `ageRating`, `originalLanguage` | `string` | No | Classificazione età (es. `"TV-MA"`) e lingua originale |
| `genres` | `string[]` | No | Codici canonici brevi in inglese (`"action"`, `"scifi"`, `"fantasy"`, `"drama"`, `"comedy"`, `"anime"`, ...) |
| `tags` | `string[]` | No | Tag/parole chiave liberi |
| `tagline`, `synopsis`, `episodeSynopsis` | `LocalizedText` | No | Frase ad effetto e trame |
| `productionCompany`, `productionUrl`, `officialUrl` | `string` | No | Studio di produzione e URL ufficiali |
| `suggestedCollection`, `collections` | `LocalizedText` / `LocalizedText[]` | No | Collezione/saga di appartenenza |
| `poster`, `backdrop`, `clearLogo` | `string` | No | Asset visivi (data URI, `attach://...`, URL o path locale) |
| `markers` | `object` | No | Intervalli in **ms**: `recap`, `intro`, `outro`, `credits`, `postCreditsScenes[]`, `chapters[]` (`title` è `LocalizedText`) |
| `cast` | `array` | No | `{ castId, actorName?, characterName?, role?, imdbPersonId?, avatar?, characterNote? }` (`role`: `"main" \| "supporting" \| "guest" \| "voice" \| "cameo"`) |
| `appearances` | `array` | No | `{ startMs, endMs, castIds: string[], sceneNote?: LocalizedText }` |

---

## 4. Linee Guida Immagini & Avatar X-Ray

### Modalità di inclusione
- **Data URI Base64 embeddato nel JSON** (es. `data:image/jxl;base64,...` o `data:image/webp;base64,...`): massima portabilità offline in un singolo `.info.cdlk`, aumenta leggermente la dimensione del payload.
- **Riferimento ad allegato interno MKV (`attach://...`)** (es. `attach://cast01.jxl` o `attach://poster.webp`): mantiene il JSON leggerissimo separando i binari delle immagini negli allegati Matroska.
- **URL HTTPS o path relativo locale**: peso zero nel JSON, richiede rete o file affiancati.

### Dimensioni consigliate
- **Avatar / Ritratti Cast X-Ray**: **`128x128`** o **`160x160` px** (rapporto 1:1 o crop centrato sul volto), ideale per bilanciare nitidezza nell'overlay e peso contenuto.

### Ordine di preferenza dei formati a cascata
1. **JPEG XL (`jxl`)** — miglior rapporto qualità/peso in assoluto.
2. **WebP (`webp`)** — eccellente compressione e ampio supporto nativo nei browser/Electron.
3. **JPEG (`jpg`)** — massima compatibilità universale per fotografie e ritratti.
4. **PNG (`png`)** — riservato a loghi trasparenti (`clearLogo`) o quando la trasparenza lossless è indispensabile.

*I reader conformi devono accettare in ingresso tutti e quattro i formati (inclusi `data:image/jxl;base64,...` e `attach://...`) con fallback pulito qualora il decoder locale non supporti un formato opzionale.*

---

## 5. Esempi Pratici

### A. Esempio Monolingua Compatto (`locales: ["it"]`)
```json
{
  "schemaVersion": "1.0",
  "locales": ["it"],
  "contentType": "movie",
  "imdbId": "tt0133093",
  "title": "Matrix",
  "originalTitle": "The Matrix",
  "releaseYear": 1999,
  "genres": ["action", "scifi"],
  "tagline": "Benvenuto nel mondo reale.",
  "synopsis": "Un programmatore scopre la verità dietro la realtà simulata.",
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
      "sceneNote": "Risveglio davanti al terminale"
    }
  ]
}
```

### B. Esempio Multilingua (`locales: ["it", "en", "ja"]`)
```json
{
  "schemaVersion": "1.0",
  "locales": ["it", "en", "ja"],
  "contentType": "episode",
  "anilistId": 16498,
  "title": ["A te, 2000 anni dopo", "To You, in 2000 Years", "二千年後の君へ"],
  "seriesTitle": ["L'attacco dei giganti", "Attack on Titan", "進撃の巨人"],
  "seasonNumber": 1,
  "episodeNumber": 1,
  "absoluteEpisodeNumber": 1,
  "genres": ["action", "drama", "fantasy", "anime"],
  "synopsis": ["L'umanità vive protetta da tre mura.", "Humanity lives behind three giant walls."],
  "markers": {
    "intro": { "startMs": 92000, "endMs": 182000 },
    "outro": { "startMs": 1320000, "endMs": 1410000 },
    "chapters": [
      { "startMs": 0, "title": ["Prologo", "Prologue", "プロローグ"] }
    ]
  },
  "cast": [
    {
      "castId": "cast01",
      "actorName": ["Yuki Kaji", "Yuki Kaji", "梶裕貴"],
      "characterName": ["Eren Jaeger", "Eren Yeager", "エレン・イェーガー"],
      "role": "voice",
      "avatar": "attach://cast01.jxl"
    }
  ]
}
```

### C. File Minimale con soli ID Esterni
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

## 6. Workflow Consigliato & Embedding CLI

- **Durante editing e condivisione rapida**: usare il sidecar `<nomeVideo>.info.cdlk` (plain JSON durante le modifiche, compresso GZIP/Zstd per archiviazione con molti avatar).
- **Distribuzione definitiva**:
  - **MKV (`mkvmerge`)**:
    ```bash
    mkvmerge -o output.mkv input.mkv --attachment-name candlekeep.cdlk --attachment-mime-type application/json --attach-file movie.info.cdlk
    ```
  - **MP4 (`ffmpeg`)**:
    ```bash
    ffmpeg -i input.mp4 -c copy -metadata cdlk="$(cat movie.info.cdlk)" output.mp4
    ```
- **Interoperabilità `.nfo`**: Candlekeep importa `.nfo` (Kodi/Jellyfin/Emby) in sola lettura come fallback ed esporta in `.nfo` risolvendo la lingua primaria senza perdere eventuali traduzioni aggiuntive nel DB.
