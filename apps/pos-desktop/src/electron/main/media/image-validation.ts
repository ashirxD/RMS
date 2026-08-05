import { APP_ERROR_CODES } from '@rms/shared-types';
import { AppError } from '@rms/shared-utils';

import { MAX_IMAGE_BYTES, type ImageFormat } from './media-constants';

/**
 * Detects an image's real format from its content, never from a claimed
 * extension or MIME type — a renamed `.exe` declaring `image/png` must not be
 * written into the media directory as if it were one.
 */

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const JPEG_SIGNATURE = Buffer.from([0xff, 0xd8, 0xff]);

function startsWith(buffer: Buffer, signature: Buffer): boolean {
  return (
    buffer.length >= signature.length && buffer.subarray(0, signature.length).equals(signature)
  );
}

/** `null` when the buffer's content does not match a supported image format. */
export function detectImageFormat(buffer: Buffer): ImageFormat | null {
  if (startsWith(buffer, PNG_SIGNATURE)) {
    return 'png';
  }
  if (startsWith(buffer, JPEG_SIGNATURE)) {
    return 'jpeg';
  }
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'webp';
  }
  return null;
}

/**
 * Throws `MEDIA_FILE_TOO_LARGE` or `MEDIA_INVALID_IMAGE`; otherwise returns
 * the detected format.
 */
export function assertValidImage(buffer: Buffer): ImageFormat {
  if (buffer.byteLength > MAX_IMAGE_BYTES) {
    throw new AppError(
      APP_ERROR_CODES.MEDIA_FILE_TOO_LARGE,
      `Images must be ${String(Math.floor(MAX_IMAGE_BYTES / (1024 * 1024)))} MB or smaller.`,
    );
  }
  const format = detectImageFormat(buffer);
  if (format === null) {
    throw new AppError(
      APP_ERROR_CODES.MEDIA_INVALID_IMAGE,
      'That file is not a supported image format.',
    );
  }
  return format;
}
