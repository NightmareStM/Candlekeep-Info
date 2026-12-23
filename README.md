# Candlekeep Info (`cdlk`)

Public specification and reference libraries for **Candlekeep Metadata (`cdlk`)**, the open, self-describing, `camelCase` metadata format designed for local video files (movies, TV series, anime, OVAs, and specials) in [Candlekeep](https://github.com/NightmareStM/Candlekep).

## Specification (Multi-Language)

| Language | File |
| :--- | :--- |
| **English** (default) | [`CANDLEKEEP_METADATA_SPEC_v1.0.md`](./CANDLEKEEP_METADATA_SPEC_v1.0.md) |
| **Italiano (`it-IT`)** | [`CANDLEKEEP_METADATA_SPEC_v1.0_it-IT.md`](./CANDLEKEEP_METADATA_SPEC_v1.0_it-IT.md) |

> **Adding a new translation:** copy `CANDLEKEEP_METADATA_SPEC_v1.0.md` to `CANDLEKEEP_METADATA_SPEC_v1.0_<locale>.md` (using BCP 47 locale tags such as `fr-FR`, `es-ES`, `de-DE`, `ja-JP`) and add a row to the table above.

## Reference Libraries

- [`lib/cdlkLocale.ts`](./lib/cdlkLocale.ts) — Helpers for `LocalizedText` normalization, compaction rules (*trailing trim*, monolingual collapse), and runtime fallback resolution.
- [`lib/cdlkCodec.ts`](./lib/cdlkCodec.ts) — Transport-agnostic encoder/decoder with automatic *magic bytes* detection (plain JSON, GZIP, Zstandard).
- [`lib/cdlkContainerService.ts`](./lib/cdlkContainerService.ts) — Reading and lossless embedding inside MKV and MP4 containers.

## Links

- Main player repository: https://github.com/NightmareStM/Candlekep
