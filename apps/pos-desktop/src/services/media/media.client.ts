import type { SavedImageDto, SaveImageInput } from '@rms/shared-types';

import { getBridge, unwrapIpcResult } from '@/ipc/renderer/ipc-client';

/**
 * Renderer-side facade for stored images.
 *
 * Images cross as base64 data URIs in both directions — never a filesystem
 * path the renderer could act on, and never a Buffer. The caller produces the
 * data URI from a standard `<input type="file">` plus `FileReader`, so no
 * native dialog and no privileged surface is involved on either side.
 *
 * `saveImage` returns the canonical data URI of what was stored alongside the
 * reference to persist, so a preview needs no second call. `readImage` is for
 * an image already referenced by a stored row.
 */
export interface MediaClient {
  saveImage(input: SaveImageInput): Promise<SavedImageDto>;
  /** `null` when the stored file is missing or no longer a readable image. */
  readImage(path: string): Promise<string | null>;
}

export function createMediaClient(): MediaClient {
  return {
    async saveImage(input: SaveImageInput): Promise<SavedImageDto> {
      return unwrapIpcResult(await getBridge().media.saveImage(input));
    },
    async readImage(path: string): Promise<string | null> {
      return unwrapIpcResult(await getBridge().media.readImage({ path }));
    },
  };
}
