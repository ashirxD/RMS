import type {
  CreateServiceChargeInput,
  CreateTaxSettingInput,
  ServiceChargeSettingDto,
  SettingsSnapshotDto,
  TaxSettingDto,
  UpdateRestaurantSettingsInput,
  UpdateServiceChargeInput,
  UpdateTaxSettingInput,
} from '@rms/shared-types';

import { getBridge, unwrapIpcResult } from '@/ipc/renderer/ipc-client';

/**
 * Renderer-side facade for the `settings` domain.
 *
 * Components depend on this interface, never on the bridge or a channel name,
 * so the transport can change and a test can render against a plain object
 * literal with no Electron and no mocking framework.
 *
 * Note the asymmetry with `MenuClient`, which returns the whole menu from every
 * mutation: `updateRestaurant` returns the full snapshot because the restaurant
 * row is a singleton the snapshot is built from, while the tax and
 * service-charge methods return only the affected row, because that is what
 * their services return. A caller that needs the rest of the snapshot refreshed
 * reloads it — no client-side merging, so the screen can never invent a state
 * the database does not hold.
 *
 * There is deliberately no delete for either. A rate applied to historical
 * sales must never disappear from that history; removal is `isActive: false`
 * through the matching update.
 */
export interface SettingsClient {
  getSnapshot(): Promise<SettingsSnapshotDto>;
  updateRestaurant(input: UpdateRestaurantSettingsInput): Promise<SettingsSnapshotDto>;
  createTaxSetting(input: CreateTaxSettingInput): Promise<TaxSettingDto>;
  updateTaxSetting(input: UpdateTaxSettingInput): Promise<TaxSettingDto>;
  createServiceCharge(input: CreateServiceChargeInput): Promise<ServiceChargeSettingDto>;
  updateServiceCharge(input: UpdateServiceChargeInput): Promise<ServiceChargeSettingDto>;
}

export function createSettingsClient(): SettingsClient {
  return {
    async getSnapshot(): Promise<SettingsSnapshotDto> {
      return unwrapIpcResult(await getBridge().settings.getSnapshot());
    },
    async updateRestaurant(input: UpdateRestaurantSettingsInput): Promise<SettingsSnapshotDto> {
      return unwrapIpcResult(await getBridge().settings.updateRestaurant(input));
    },
    async createTaxSetting(input: CreateTaxSettingInput): Promise<TaxSettingDto> {
      return unwrapIpcResult(await getBridge().settings.createTaxSetting(input));
    },
    async updateTaxSetting(input: UpdateTaxSettingInput): Promise<TaxSettingDto> {
      return unwrapIpcResult(await getBridge().settings.updateTaxSetting(input));
    },
    async createServiceCharge(input: CreateServiceChargeInput): Promise<ServiceChargeSettingDto> {
      return unwrapIpcResult(await getBridge().settings.createServiceCharge(input));
    },
    async updateServiceCharge(input: UpdateServiceChargeInput): Promise<ServiceChargeSettingDto> {
      return unwrapIpcResult(await getBridge().settings.updateServiceCharge(input));
    },
  };
}
