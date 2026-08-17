import type { SystemSettingsDto, UpdateSystemSettingsInput } from '@rms/shared-types';

import { getBridge, unwrapIpcResult } from '@/ipc/renderer/ipc-client';

/**
 * Renderer-side facade for operational POS preferences.
 *
 * Transport only. Reading `theme` here does not apply a theme, and reading
 * `keyboardShortcuts` does not bind a key — those are screen concerns for the
 * pages that will consume this client.
 *
 * `update` is a partial patch: every field on the input is optional, and only
 * the keys supplied are written. Sending the whole object back is therefore
 * unnecessary, and avoiding it removes a class of bug where two screens
 * overwrite each other's untouched settings.
 */
export interface SystemSettingsClient {
  getAll(): Promise<SystemSettingsDto>;
  update(input: UpdateSystemSettingsInput): Promise<SystemSettingsDto>;
}

export function createSystemSettingsClient(): SystemSettingsClient {
  return {
    async getAll(): Promise<SystemSettingsDto> {
      return unwrapIpcResult(await getBridge().systemSettings.getAll());
    },
    async update(input: UpdateSystemSettingsInput): Promise<SystemSettingsDto> {
      return unwrapIpcResult(await getBridge().systemSettings.update(input));
    },
  };
}
