/**
 * Stored images: the restaurant logo, category pictures, menu-item photos.
 *
 * `MEDIA_KINDS` moved here from `electron/main/media/media-constants.ts` when
 * the IPC boundary needed it, exactly as `PRINTER_ROLES` did — a value the
 * renderer must name is cross-process vocabulary. The main-process-only halves
 * (size ceiling, format sniffing, extension and MIME maps) deliberately stay
 * behind in that file: the renderer has no business knowing them.
 */
export const MEDIA_KINDS = {
  LOGO: 'logo',
  CATEGORY: 'category',
  MENU_ITEM: 'menu-item',
} as const;

export type MediaKind = (typeof MEDIA_KINDS)[keyof typeof MEDIA_KINDS];

export interface SaveImageInput {
  /**
   * `data:<mime>;base64,<payload>`.
   *
   * The renderer produces this from a standard `<input type="file">` and
   * `FileReader` — no filesystem access, and no native dialog channel, is
   * needed on either side of the bridge. The declared MIME is never trusted:
   * the main process sniffs the actual content.
   */
  readonly dataUri: string;
  readonly kind: MediaKind;
}

export interface SavedImageDto {
  /** Opaque stored reference, relative to the media root. Never an absolute path. */
  readonly path: string;
  /** Canonical data URI of what was stored, so a preview needs no second call. */
  readonly dataUri: string;
}
