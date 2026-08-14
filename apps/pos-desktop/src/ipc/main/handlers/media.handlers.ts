import { z } from 'zod';

import { IPC_CHANNELS, MEDIA_KINDS } from '@rms/shared-types';

import type { MediaService } from '@/services/media/media.service';

import type { IpcRouter } from '../ipc-router';

/**
 * A base64 data URI, length-capped at the boundary.
 *
 * 8 MB of base64 decodes to roughly 6 MB, comfortably above the service's own
 * 5 MB image ceiling — this cap exists so an absurd payload is refused before
 * it is ever decoded, not to restate the size rule. The service still checks
 * the real decoded size, and sniffs magic bytes to decide whether the content
 * is genuinely an image; the MIME declared in the string is never trusted.
 */
const dataUri = z
  .string()
  .max(8 * 1024 * 1024)
  .startsWith('data:');

const saveImageSchema = z.object({
  dataUri,
  kind: z.enum([MEDIA_KINDS.LOGO, MEDIA_KINDS.CATEGORY, MEDIA_KINDS.MENU_ITEM]),
});

/**
 * A stored reference, never a filesystem path the renderer chose.
 *
 * The service is the authority here: it resolves against the media root and
 * refuses anything escaping it. This schema only keeps the obviously-hostile
 * shapes from getting that far.
 */
const readImageSchema = z.object({
  path: z.string().trim().min(1).max(300),
});

export interface MediaHandlerDependencies {
  readonly mediaService: MediaService;
}

/**
 * Images cross the bridge as base64 data URIs in both directions.
 *
 * There is deliberately no file-picker channel. A sandboxed renderer can turn
 * a chosen file into a data URI with `<input type="file">` and `FileReader`,
 * so opening Electron's native dialog would widen the privileged surface for
 * no benefit. The renderer never learns an absolute path, and no filesystem
 * primitive is reachable from it.
 */
export function registerMediaHandlers(
  router: IpcRouter,
  dependencies: MediaHandlerDependencies,
): void {
  router.register(IPC_CHANNELS.MEDIA_SAVE_IMAGE, saveImageSchema, (payload) =>
    dependencies.mediaService.saveImage(payload),
  );

  router.register(IPC_CHANNELS.MEDIA_READ_IMAGE, readImageSchema, (payload) =>
    dependencies.mediaService.readImageDataUri(payload.path),
  );
}
