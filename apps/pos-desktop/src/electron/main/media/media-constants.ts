/**
 * Where a stored image belongs, and the limits it must satisfy.
 *
 * Node-touching-adjacent (the file this feeds, `image-validation.ts`, types
 * against `Buffer`) so it lives under `electron/main/`, not `services/media/`
 * — Sprint 2's rule is that `src/services/**` contains only `*.service.ts`
 * and `*.client.ts`; anything else there would be linted with browser globals
 * and excluded from the Node `tsconfig`, exactly the landmine Sprint 2
 * documented for migrations before moving them under `src/database/`.
 */

/*
 * `MEDIA_KINDS` / `MediaKind` used to live here. They moved to
 * `@rms/shared-types` when the IPC boundary needed the renderer to name a kind
 * — the same move `PRINTER_ROLES` made. Everything below is main-process-only
 * and stays put.
 */

/**
 * 5 MB. A ceiling against an accidental multi-hundred-megabyte upload, not a
 * quality target — a logo or a menu-item photo has no legitimate reason to
 * approach it.
 */
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

export type ImageFormat = 'png' | 'jpeg' | 'webp';

/** File extension to use when writing a detected format to disk. */
export const IMAGE_FORMAT_EXTENSIONS: Readonly<Record<ImageFormat, string>> = Object.freeze({
  png: 'png',
  jpeg: 'jpg',
  webp: 'webp',
});

/**
 * MIME type to declare when handing a stored image back as a data URI.
 *
 * Keyed on the *detected* format, never on the file extension — the extension
 * is something this application wrote, but re-deriving the type from content
 * keeps the read path honest if a file is ever replaced on disk.
 */
export const IMAGE_FORMAT_MIME_TYPES: Readonly<Record<ImageFormat, string>> = Object.freeze({
  png: 'image/png',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
});
