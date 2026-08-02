import type { AppInfo } from '@rms/shared-types';

import { getBridge, unwrapIpcResult } from '@/ipc/renderer/ipc-client';

/**
 * Renderer-side application service for the `system` domain.
 *
 * This is the layer the UI is allowed to talk to. Components never import
 * `getBridge` or reference a channel name — they depend on this interface, so:
 *
 *   - the transport can change (IPC today, an HTTP call from a browser build
 *     tomorrow) without a single component changing;
 *   - a test renders components against a plain object literal, with no
 *     Electron and no mocking framework.
 *
 * Naming convention: `*.client.ts` runs in the renderer, `*.service.ts` runs in
 * the main process. ESLint enforces that the former never imports the latter.
 */
export interface SystemClient {
  getAppInfo(): Promise<AppInfo>;
}

export function createSystemClient(): SystemClient {
  return {
    async getAppInfo(): Promise<AppInfo> {
      return unwrapIpcResult(await getBridge().system.getAppInfo());
    },
  };
}
