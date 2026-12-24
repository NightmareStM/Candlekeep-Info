# Candlekeep Info (`cdlk`) — Reference Libraries

Zero-dependency libraries organized by language. Each folder includes an **all-in-one** entry point.

| Language | Folder | All-in-One Entry Point | Notes |
| :--- | :--- | :--- | :--- |
| **TypeScript** (Node / Electron) | [`./typescript`](./typescript) | [`index.ts`](./typescript/index.ts) | Full reference: locale helpers, codec (JSON/GZIP/Zstd), MKV/MP4 container service |
| **JavaScript** (Vanilla Browser / ESM) | [`./javascript`](./javascript) | [`candlekeepInfo.js`](./javascript/candlekeepInfo.js) | Uses native `CompressionStream` / `DecompressionStream`, X-Ray lookup |
| **C#** (.NET 6+) | [`./csharp`](./csharp) | [`CandlekeepInfo.cs`](./csharp/CandlekeepInfo.cs) | Single-file: `System.Text.Json`, `GZipStream`, schema DTOs, X-Ray lookup |
| **C++** (C++17) | [`./cpp`](./cpp) | [`candlekeep_info.hpp`](./cpp/candlekeep_info.hpp) | Header-only: magic bytes, `LocalizedText` fallback/compaction, X-Ray lookup |
| **C** (C99) | [`./c`](./c) | [`candlekeep_info.h`](./c/candlekeep_info.h) + [`candlekeep_info.c`](./c/candlekeep_info.c) | Magic bytes detection, BCP 47 matcher, `LocalizedText` fallback |
| **Java** (Java 11+) | [`./java`](./java) | [`CandlekeepInfo.java`](./java/CandlekeepInfo.java) | Single-file: GZIP codec, `LocalizedText` fallback/compaction, X-Ray lookup |
| **PHP** (PHP 8.0+) | [`./php`](./php) | [`CandlekeepInfo.php`](./php/CandlekeepInfo.php) | Single-file: magic bytes, `gzdecode`/`gzencode` GZIP codec, `LocalizedText`, X-Ray lookup |
