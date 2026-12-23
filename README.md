# Candlekeep Info (`cdlk`)

Specifica pubblica e librerie di riferimento per **Candlekeep Metadata (`cdlk`)**, il formato aperto e autodescrittivo progettato per file video locali (film, serie TV, anime, OVA e speciali) in [Candlekeep](https://github.com/NightmareStM/Candlekep).

## Contenuto del repository

- [`CANDLEKEEP_METADATA_SPEC_v1.0.md`](./CANDLEKEEP_METADATA_SPEC_v1.0.md) — Specifica completa v1.0 (schema `camelCase`, supporto multilingua compatto `locales` + `LocalizedText`, marker temporali, X-Ray, linee guida immagini e embedding MKV/MP4).
- [`lib/cdlkLocale.ts`](./lib/cdlkLocale.ts) — Helper per normalizzazione e risoluzione `LocalizedText` (con regole di compattazione e *trailing trim*).
- [`lib/cdlkCodec.ts`](./lib/cdlkCodec.ts) — Encoder/decoder *transport-agnostic* con rilevamento automatico *magic bytes* (JSON plain, GZIP, Zstandard).
- [`lib/cdlkContainerService.ts`](./lib/cdlkContainerService.ts) — Lettura e scrittura (embedding lossless) nei container MKV e MP4.

## Collegamenti

- Player principale: https://github.com/NightmareStM/Candlekep
