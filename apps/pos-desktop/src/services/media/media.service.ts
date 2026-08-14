import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';

import { APP_ERROR_CODES } from '@rms/shared-types';
import { AppError, createId } from '@rms/shared-utils';

import type { Logger } from '@/electron/main/logging/logger';
import { assertValidImage, detectImageFormat } from '@/electron/main/media/image-validation';
import {
  IMAGE_FORMAT_EXTENSIONS,
  IMAGE_FORMAT_MIME_TYPES,
  MAX_IMAGE_BYTES,
  type MediaKind,
} from '@/electron/main/media/media-constants';

export interface MediaServiceDependencies {
  /**
   * Absolute path to the media root, injected rather than resolved here —
   * the same shape `BackupService` takes its directory in, which keeps this
   * service free of any dependency on Electron's `app`.
   */
  readonly mediaDirectory: string;
  readonly logger: Logger;
}

export interface SaveImageInput {
  /** `data:<mime>;base64,<payload>`. The declared mime is never trusted. */
  readonly dataUri: string;
  readonly kind: MediaKind;
}

export interface SavedImageDto {
  /** Stored reference, relative to the media root: `<kind>/<uuidv7>.<ext>`. */
  readonly path: string;
  /** Canonical data URI of what was actually written, for immediate preview. */
  readonly dataUri: string;
}

/**
 * Stores and serves the images admin screens upload: the restaurant logo,
 * category pictures, menu-item photos.
 *
 * Two rules shape everything here:
 *
 * 1. **Content decides the type, never the caller.** The declared MIME in a
 *    data URI is attacker-controlled, so `assertValidImage` sniffs magic bytes
 *    and the result of *that* picks the extension written to disk.
 * 2. **The renderer never sees a filesystem path.** It sends bytes and
 *    receives bytes; what crosses this boundary is a data URI plus an opaque
 *    relative reference the database stores. No absolute path, and no
 *    filesystem operation, is ever exposed.
 *
 * Images live on disk rather than in SQLite for the same reason backups are
 * `VACUUM INTO` files: keeping the transactional database small keeps backup
 * and integrity-check times bounded as an estate of photos grows.
 */
export interface MediaService {
  /** Validate, store, and return the reference to persist on the owning row. */
  saveImage(input: SaveImageInput): SavedImageDto;
  /**
   * Read a stored image back as a data URI.
   *
   * `null` when the file is absent or no longer readable as an image — a
   * missing photo must degrade to "no picture", never break the menu read that
   * asked for it. A *malformed* reference (one escaping the media root) throws
   * instead: that is a tampered value or a bug, not a data condition.
   */
  readImageDataUri(storedPath: string): string | null;
}

const BASE64_MARKER = ';base64,';
/** base64 inflates by 4/3; refuse before allocating a buffer for the decode. */
const MAX_BASE64_LENGTH = Math.ceil((MAX_IMAGE_BYTES * 4) / 3) + 4;

export function createMediaService(dependencies: MediaServiceDependencies): MediaService {
  const logger = dependencies.logger.child('media');
  const root = resolve(dependencies.mediaDirectory);

  function decodeDataUri(dataUri: string): Buffer {
    const marker = dataUri.indexOf(BASE64_MARKER);
    if (!dataUri.startsWith('data:') || marker === -1) {
      throw new AppError(
        APP_ERROR_CODES.MEDIA_INVALID_IMAGE,
        'That file could not be read as an image.',
      );
    }
    const payload = dataUri.slice(marker + BASE64_MARKER.length);
    if (payload.length > MAX_BASE64_LENGTH) {
      throw new AppError(
        APP_ERROR_CODES.MEDIA_FILE_TOO_LARGE,
        `Images must be ${String(Math.floor(MAX_IMAGE_BYTES / (1024 * 1024)))} MB or smaller.`,
      );
    }
    // Node's decoder is lenient with non-base64 input and yields garbage rather
    // than throwing — which is fine, because the magic-byte check below is what
    // actually decides whether this is an image.
    return Buffer.from(payload, 'base64');
  }

  /**
   * Resolve a stored reference to an absolute path, refusing anything that
   * escapes the media root.
   *
   * `resolve` collapses `..` segments and lets an absolute input replace the
   * base entirely, so comparing the *result* against the root — rather than
   * scanning the input for `..` — catches traversal, absolute paths, and
   * Windows drive-letter tricks with one check.
   */
  function resolveWithinRoot(storedPath: string): string {
    if (storedPath.trim().length === 0 || storedPath.includes('\0')) {
      throw new AppError(APP_ERROR_CODES.MEDIA_INVALID_IMAGE, 'That image reference is not valid.');
    }
    const absolute = resolve(root, storedPath);
    if (!absolute.startsWith(root + sep)) {
      throw new AppError(APP_ERROR_CODES.MEDIA_INVALID_IMAGE, 'That image reference is not valid.');
    }
    return absolute;
  }

  return {
    saveImage(input: SaveImageInput): SavedImageDto {
      const buffer = decodeDataUri(input.dataUri);
      // Throws MEDIA_FILE_TOO_LARGE / MEDIA_INVALID_IMAGE. The detected format,
      // not the caller's claim, determines what is written.
      const format = assertValidImage(buffer);

      // The filename is a UUIDv7 the application generates, so no caller-
      // supplied text ever reaches the filesystem and traversal is impossible
      // on this path by construction.
      const fileName = `${createId()}.${IMAGE_FORMAT_EXTENSIONS[format]}`;
      const storedPath = `${input.kind}/${fileName}`;
      const absolute = resolveWithinRoot(storedPath);

      try {
        mkdirSync(join(root, input.kind), { recursive: true });
        writeFileSync(absolute, buffer);
      } catch (error) {
        // The path is never interpolated into the message: an AppError message
        // reaches the renderer verbatim and would put the owner's home
        // directory on the till screen.
        throw new AppError(APP_ERROR_CODES.MEDIA_INVALID_IMAGE, 'That image could not be saved.', {
          cause: error,
        });
      }

      logger.info('Image stored', { kind: input.kind, bytes: buffer.byteLength });
      return {
        path: storedPath,
        dataUri: `data:${IMAGE_FORMAT_MIME_TYPES[format]};base64,${buffer.toString('base64')}`,
      };
    },

    readImageDataUri(storedPath: string): string | null {
      const absolute = resolveWithinRoot(storedPath);
      if (!existsSync(absolute)) {
        return null;
      }
      let buffer: Buffer;
      try {
        buffer = readFileSync(absolute);
      } catch (error) {
        logger.warn('Stored image could not be read', { cause: String(error) });
        return null;
      }
      const format = detectImageFormat(buffer);
      if (format === null) {
        logger.warn('Stored image is no longer a recognisable image');
        return null;
      }
      return `data:${IMAGE_FORMAT_MIME_TYPES[format]};base64,${buffer.toString('base64')}`;
    },
  };
}
