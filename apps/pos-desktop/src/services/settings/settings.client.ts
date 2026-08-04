import type { SettingsSnapshotDto, UpdateRestaurantSettingsInput } from '@rms/shared-types';

import { getBridge, unwrapIpcResult } from '@/ipc/renderer/ipc-client';

/**
 * Renderer-side facade for the `settings` domain.
 *
 * Components depend on this interface, never on the bridge or a channel name,
 * so the transport can change and a test can render against a plain object
 * literal with no Electron and no mocking framework.
 */
export interface SettingsClient {
  getSnapshot(): Promise<SettingsSnapshotDto>;
  updateRestaurant(input: UpdateRestaurantSettingsInput): Promise<SettingsSnapshotDto>;
}

export function createSettingsClient(): SettingsClient {
  return {
    async getSnapshot(): Promise<SettingsSnapshotDto> {
      return unwrapIpcResult(await getBridge().settings.getSnapshot());
    },
    async updateRestaurant(input: UpdateRestaurantSettingsInput): Promise<SettingsSnapshotDto> {
      return unwrapIpcResult(await getBridge().settings.updateRestaurant(input));
    },
  };
}
