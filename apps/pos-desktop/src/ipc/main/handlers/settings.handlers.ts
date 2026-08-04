import { z } from 'zod';

import { IPC_CHANNELS, SUPPORTED_CURRENCY_CODES } from '@rms/shared-types';

import type { SettingsService } from '@/services/settings/settings.service';

import type { IpcRouter } from '../ipc-router';

/** Empty string is not a null; the UI sends "" for a cleared optional field. */
const optionalText = z
  .string()
  .max(200)
  .nullable()
  .transform((value) => (value === null || value.trim().length === 0 ? null : value.trim()));

const updateRestaurantSchema = z.object({
  name: z.string().trim().min(1).max(120),
  legalName: optionalText,
  addressLine1: optionalText,
  addressLine2: optionalText,
  city: optionalText,
  postalCode: optionalText,
  countryCode: optionalText,
  phone: optionalText,
  email: optionalText,
  taxRegistrationNumber: optionalText,
  currency: z.enum(SUPPORTED_CURRENCY_CODES),
  locale: z.string().trim().min(2).max(35),
  timezone: z.string().trim().min(1).max(64),
  receiptHeader: z.string().max(500).nullable(),
  receiptFooter: z.string().max(500).nullable(),
});

export interface SettingsHandlerDependencies {
  readonly settingsService: SettingsService;
}

export function registerSettingsHandlers(
  router: IpcRouter,
  dependencies: SettingsHandlerDependencies,
): void {
  router.register(IPC_CHANNELS.SETTINGS_GET_SNAPSHOT, z.undefined(), () =>
    dependencies.settingsService.getSnapshot(),
  );

  router.register(IPC_CHANNELS.SETTINGS_UPDATE_RESTAURANT, updateRestaurantSchema, (payload) =>
    dependencies.settingsService.updateRestaurant(payload),
  );
}
