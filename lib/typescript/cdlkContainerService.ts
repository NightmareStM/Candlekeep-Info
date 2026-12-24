import fs from 'fs';
import os from 'os';
import path from 'path';
import { execFile } from 'child_process';
import { promisify } from 'util';
import ffmpegStatic from 'ffmpeg-static';
// eslint-disable-next-line @typescript-eslint/no-var-requires
const ffprobeStatic = require('ffprobe-static') as { path: string };
import { CandlekeepDocument } from '../../shared/types';
import { CdlkCodec } from './cdlkCodec';

const execFileAsync = promisify(execFile);

function resolveBinary(rawPath: string | null | undefined): string | null {
  if (!rawPath) return null;
  return rawPath.replace('app.asar', 'app.asar.unpacked');
}

/**
 * Gestisce lettura e scrittura di payload Candlekeep Metadata (`cdlk`)
 * da sidecar `.info.cdlk`, allegati MKV e box/tag MP4.
 */
export class CdlkContainerService {
  public static getSidecarPath(videoPath: string): string {
    const ext = path.extname(videoPath);
    const base = ext ? videoPath.slice(0, -ext.length) : videoPath;
    return `${base}.info.cdlk`;
  }

  public static readSidecar(videoPath: string): { doc: CandlekeepDocument; path: string } | null {
    try {
      const sidecarPath = this.getSidecarPath(videoPath);
      if (!fs.existsSync(sidecarPath)) return null;
      const buffer = fs.readFileSync(sidecarPath);
      const doc = CdlkCodec.decode(buffer);
      return doc ? { doc, path: sidecarPath } : null;
    } catch (err) {
      console.warn('[CDLK] Errore lettura sidecar .info.cdlk:', err);
      return null;
    }
  }

  public static async readEmbedded(videoPath: string): Promise<CandlekeepDocument | null> {
    if (!videoPath || !fs.existsSync(videoPath)) return null;
    const ext = path.extname(videoPath).toLowerCase();

    if (ext === '.mp4' || ext === '.m4v' || ext === '.mov') {
      const mp4BoxDoc = this.readMp4CdlkBox(videoPath);
      if (mp4BoxDoc) return mp4BoxDoc;
    }

    const ffprobePath = resolveBinary(ffprobeStatic.path);
    const ffmpegPath = resolveBinary(ffmpegStatic);
    if (!ffprobePath) return null;

    try {
      const { stdout } = await execFileAsync(
        ffprobePath,
        ['-v', 'quiet', '-print_format', 'json', '-show_format', '-show_streams', videoPath],
        { timeout: 12000, maxBuffer: 4 * 1024 * 1024 }
      );
      const info = JSON.parse(stdout || '{}');

      // 1. Allegato MKV (candlekeep.cdlk)
      const streams: any[] = Array.isArray(info?.streams) ? info.streams : [];
      const attachment = streams.find(
        (s) =>
          s?.codec_type === 'attachment' &&
          (String(s?.tags?.filename || '').toLowerCase() === 'candlekeep.cdlk' ||
            String(s?.tags?.filename || '').toLowerCase().endsWith('.info.cdlk') ||
            String(s?.tags?.mimetype || '').toLowerCase() === 'application/vnd.candlekeep.metadata+json')
      );

      if (attachment && ffmpegPath && Number.isFinite(Number(attachment.index))) {
        const tmpFile = path.join(os.tmpdir(), `candlekeep-cdlk-${Date.now()}-${Math.random().toString(36).slice(2)}.cdlk`);
        try {
          await execFileAsync(
            ffmpegPath,
            ['-y', '-dump_attachment:' + String(attachment.index), tmpFile, '-i', videoPath],
            { timeout: 15000 }
          );
          if (fs.existsSync(tmpFile)) {
            const buf = fs.readFileSync(tmpFile);
            return CdlkCodec.decode(buf);
          }
        } finally {
          try {
            if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
          } catch {
            /* ignore cleanup error */
          }
        }
      }

      // 2. Tag MP4/MKV di fallback (format.tags.cdlk / CANDLEKEEP_METADATA)
      const tags = info?.format?.tags || {};
      const rawTag = tags.cdlk ?? tags.CDLK ?? tags.CANDLEKEEP_METADATA ?? tags.candlekeep_metadata;
      if (typeof rawTag === 'string' && rawTag.trim()) {
        return CdlkCodec.decode(Buffer.from(rawTag.trim(), 'utf8'));
      }
    } catch {
      // Silenzioso: file senza allegati o probe non riuscito
    }

    return null;
  }

  /**
   * Legge rapidamente un box custom `cdlk` dentro `moov/udta` (o `moov/udta/meta`) di un MP4 senza remuxare.
   */
  private static readMp4CdlkBox(filePath: string): CandlekeepDocument | null {
    let fd: number | null = null;
    try {
      const stat = fs.statSync(filePath);
      fd = fs.openSync(filePath, 'r');

      const findBox = (start: number, end: number, targetType: string): { payloadStart: number; end: number } | null => {
        let offset = start;
        const header = Buffer.alloc(16);
        while (offset + 8 <= end) {
          const readBytes = fs.readSync(fd!, header, 0, 8, offset);
          if (readBytes < 8) break;
          let size = header.readUInt32BE(0);
          const type = header.toString('ascii', 4, 8);
          let headerLen = 8;
          if (size === 1) {
            if (offset + 16 > end) break;
            fs.readSync(fd!, header, 8, 8, offset + 8);
            size = Number(header.readBigUInt64BE(8));
            headerLen = 16;
          } else if (size === 0) {
            size = end - offset;
          }
          if (size < headerLen || offset + size > end) break;
          if (type === targetType) {
            return { payloadStart: offset + headerLen, end: offset + size };
          }
          offset += size;
        }
        return null;
      };

      const moov = findBox(0, stat.size, 'moov');
      if (!moov) return null;
      const udta = findBox(moov.payloadStart, moov.end, 'udta');
      if (!udta) return null;

      let cdlk = findBox(udta.payloadStart, udta.end, 'cdlk');
      if (!cdlk) {
        const meta = findBox(udta.payloadStart, udta.end, 'meta');
        if (meta && meta.payloadStart + 4 < meta.end) {
          // FullBox meta ha 4 byte version/flags prima dei sub-box
          cdlk = findBox(meta.payloadStart + 4, meta.end, 'cdlk');
        }
      }
      if (!cdlk) return null;

      const length = cdlk.end - cdlk.payloadStart;
      if (length <= 0 || length > 16 * 1024 * 1024) return null;
      const buf = Buffer.alloc(length);
      fs.readSync(fd, buf, 0, length, cdlk.payloadStart);
      return CdlkCodec.decode(buf);
    } catch {
      return null;
    } finally {
      if (fd !== null) {
        try {
          fs.closeSync(fd);
        } catch {
          /* ignore */
        }
      }
    }
  }

  /**
   * Embedda il payload `cdlk` dentro un file MKV o MP4 tramite remux lossless (`-c copy`).
   */
  public static async embedIntoContainer(videoPath: string, payload: Buffer): Promise<void> {
    const ffmpegPath = resolveBinary(ffmpegStatic);
    if (!ffmpegPath) {
      throw new Error('ffmpeg non disponibile per l’embedding nel container.');
    }
    if (!fs.existsSync(videoPath)) {
      throw new Error(`File video non trovato: ${videoPath}`);
    }

    const ext = path.extname(videoPath).toLowerCase();
    const dir = path.dirname(videoPath);
    const base = path.basename(videoPath, ext);
    const tmpVideo = path.join(dir, `.${base}.cdlk-tmp${ext}`);
    const tmpAttach = path.join(os.tmpdir(), `candlekeep-attach-${Date.now()}.cdlk`);

    try {
      if (ext === '.mkv' || ext === '.webm') {
        fs.writeFileSync(tmpAttach, payload);
        await execFileAsync(
          ffmpegPath,
          [
            '-y',
            '-i',
            videoPath,
            '-map',
            '0',
            '-c',
            'copy',
            '-attach',
            tmpAttach,
            '-metadata:s:t',
            'filename=candlekeep.cdlk',
            '-metadata:s:t',
            'mimetype=application/vnd.candlekeep.metadata+json',
            tmpVideo,
          ],
          { timeout: 120000 }
        );
      } else if (ext === '.mp4' || ext === '.m4v' || ext === '.mov') {
        const b64 = payload.toString('base64');
        await execFileAsync(
          ffmpegPath,
          [
            '-y',
            '-i',
            videoPath,
            '-map',
            '0',
            '-c',
            'copy',
            '-movflags',
            'use_metadata_tags',
            '-metadata',
            `cdlk=${b64}`,
            tmpVideo,
          ],
          { timeout: 120000 }
        );
      } else {
        throw new Error(`Formato container non supportato per embedding: ${ext}`);
      }

      if (!fs.existsSync(tmpVideo) || fs.statSync(tmpVideo).size === 0) {
        throw new Error('Output remux vuoto o non valido.');
      }

      fs.renameSync(tmpVideo, videoPath);
    } finally {
      try {
        if (fs.existsSync(tmpAttach)) fs.unlinkSync(tmpAttach);
      } catch {
        /* ignore */
      }
      try {
        if (fs.existsSync(tmpVideo)) fs.unlinkSync(tmpVideo);
      } catch {
        /* ignore */
      }
    }
  }
}
