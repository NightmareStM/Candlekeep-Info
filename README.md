# Candlekeep Info (`cdlk`)

Public specification and reference libraries for **Candlekeep Metadata (`cdlk`)**, the open, self-describing, `camelCase` metadata format designed for local video files (movies, TV series, anime, OVAs, and specials) in [Candlekeep](https://github.com/NightmareStM/Candlekep).

## Specification (Multi-Language)

| Language | File |
| :--- | :--- |
| **English** (default) | [`CANDLEKEEP_METADATA_SPEC_v1.0.md`](./CANDLEKEEP_METADATA_SPEC_v1.0.md) |
| **Italiano (`it-IT`)** | [`CANDLEKEEP_METADATA_SPEC_v1.0_it-IT.md`](./CANDLEKEEP_METADATA_SPEC_v1.0_it-IT.md) |

> **Adding a new translation:** copy `CANDLEKEEP_METADATA_SPEC_v1.0.md` to `CANDLEKEEP_METADATA_SPEC_v1.0_<locale>.md` (using BCP 47 locale tags such as `fr-FR`, `es-ES`, `de-DE`, `ja-JP`) and add a row to the table above.

## Reference Libraries ([`lib/`](./lib/README.md))

- **TypeScript** ([`lib/typescript/index.ts`](./lib/typescript/index.ts)) — All-in-one barrel re-exporting `cdlkLocale.ts`, `cdlkCodec.ts`, and `cdlkContainerService.ts`.
- **JavaScript (Vanilla Browser / ESM)** ([`lib/javascript/candlekeepInfo.js`](./lib/javascript/candlekeepInfo.js)) — All-in-one browser/ESM module (`cdlkLocale.js` + `cdlkCodec.js` + X-Ray lookup).
- **C# (.NET 6+)** ([`lib/csharp/CandlekeepInfo.cs`](./lib/csharp/CandlekeepInfo.cs)) — Single-file library with `System.Text.Json` and `GZipStream`.
- **C++ (C++17)** ([`lib/cpp/candlekeep_info.hpp`](./lib/cpp/candlekeep_info.hpp)) — Header-only library with structs, magic-bytes detection, `LocalizedText` helpers, and X-Ray lookup.
- **C (C99)** ([`lib/c/candlekeep_info.h`](./lib/c/candlekeep_info.h), [`lib/c/candlekeep_info.c`](./lib/c/candlekeep_info.c)) — Lightweight magic-bytes detection and BCP 47 fallback resolver.
- **Java (11+)** ([`lib/java/CandlekeepInfo.java`](./lib/java/CandlekeepInfo.java)) — Single-file library with GZIP codec, `LocalizedText` helpers, and X-Ray lookup.
- **PHP (8.0+)** ([`lib/php/CandlekeepInfo.php`](./lib/php/CandlekeepInfo.php)) — Single-file library with magic-bytes detection, GZIP codec, `LocalizedText` helpers, and X-Ray lookup.

## Links

- Main player repository: https://github.com/NightmareStM/Candlekep
