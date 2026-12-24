/**
 * Candlekeep Info (`cdlk`) v1.0 — Vanilla JS Transport-Agnostic Codec (Browser & ESM)
 *
 * Detects plain UTF-8 JSON (`{`), GZIP (`1F 8B`), and Zstandard (`28 B5 2F FD`) via magic bytes.
 * Uses native Web Streams `DecompressionStream('gzip')` / `CompressionStream('gzip')` in browsers
 * and modern runtimes with zero external dependencies.
 */

const textDecoder = new TextDecoder('utf-8');
const textEncoder = new TextEncoder();

/**
 * Detects the compression format of a `cdlk` binary payload from its magic bytes.
 * @param {Uint8Array | ArrayBuffer} input
 * @returns {'gzip' | 'zstd' | 'none' | 'unknown'}
 */
export function detectCdlkFormat(input) {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  if (bytes.length < 2) return 'unknown';
  if (bytes[0] === 0x1f && bytes[1] === 0x8b) return 'gzip';
  if (
    bytes.length >= 4 &&
    bytes[0] === 0x28 &&
    bytes[1] === 0xb5 &&
    bytes[2] === 0x2f &&
    bytes[3] === 0xfd
  ) {
    return 'zstd';
  }
  const head = textDecoder.decode(bytes.subarray(0, Math.min(bytes.length, 64))).trimStart();
  return head.startsWith('{') ? 'none' : 'unknown';
}

/**
 * Decodes a `cdlk` payload (plain JSON or GZIP) into a JS object.
 * Throws if Zstd is encountered without a custom `zstdDecompress` callback.
 *
 * @param {Uint8Array | ArrayBuffer} input
 * @param {{ zstdDecompress?: (bytes: Uint8Array) => Promise<Uint8Array> | Uint8Array }} [options]
 * @returns {Promise<Record<string, any> | null>}
 */
export async function decodeCdlk(input, options = {}) {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  const format = detectCdlkFormat(bytes);

  let jsonBytes;
  if (format === 'none') {
    jsonBytes = bytes;
  } else if (format === 'gzip') {
    if (typeof DecompressionStream !== 'function') {
      throw new Error('DecompressionStream("gzip") is not available in this environment.');
    }
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
    jsonBytes = new Uint8Array(await new Response(stream).arrayBuffer());
  } else if (format === 'zstd') {
    if (typeof options.zstdDecompress !== 'function') {
      throw new Error('Zstd payload detected; pass options.zstdDecompress to decode it.');
    }
    jsonBytes = await options.zstdDecompress(bytes);
  } else {
    return null;
  }

  const parsed = JSON.parse(textDecoder.decode(jsonBytes));
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
  return parsed;
}

/**
 * Encodes a `cdlk` document object as plain UTF-8 JSON or GZIP bytes.
 *
 * @param {Record<string, any>} doc
 * @param {{ compression?: 'none' | 'gzip', pretty?: boolean }} [options]
 * @returns {Promise<Uint8Array>}
 */
export async function encodeCdlk(doc, options = {}) {
  const { compression = 'none', pretty = false } = options;
  const json = JSON.stringify(doc, null, pretty ? 2 : undefined);
  const raw = textEncoder.encode(json);

  if (compression === 'gzip') {
    if (typeof CompressionStream !== 'function') {
      throw new Error('CompressionStream("gzip") is not available in this environment.');
    }
    const stream = new Blob([raw]).stream().pipeThrough(new CompressionStream('gzip'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }
  return raw;
}
