import { z } from 'zod';

import { CHARGE_SCOPES, IPC_CHANNELS, SUPPORTED_CURRENCY_CODES } from '@rms/shared-types';

import type { SettingsService } from '@/services/settings/settings.service';

import type { IpcRouter } from '../ipc-router';

const identifier = z.uuid();
const chargeScope = z.enum([
  CHARGE_SCOPES.ALL,
  CHARGE_SCOPES.DINE_IN,
  CHARGE_SCOPES.TAKEAWAY,
  CHARGE_SCOPES.DELIVERY,
]);
/** Parts per million; 1_000_000 ppm = 100%. Structural bound, not the domain rule. */
const ratePpm = z.number().int().min(0).max(1_000_000);
const code = z.string().trim().min(1).max(32);
const displayName = z.string().trim().min(1).max(80);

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

/*
 * Boundary schemas for tax and service charges.
 *
 * Shape and structural range only. The business rules — "a charge is a
 * percentage or a fixed amount, never both", the minimum-guests floor — stay
 * in the domain, where they are already enforced and tested. Restating them
 * here would mean two places to change and two chances to disagree.
 */
const createTaxSchema = z.object({
  code,
  name: displayName,
  ratePpm,
  isInclusive: z.boolean(),
  scope: chargeScope,
  sortOrder: z.number().int().min(0).optional(),
});

const updateTaxSchema = createTaxSchema.extend({
  id: identifier,
  isActive: z.boolean(),
});

const createChargeSchema = z.object({
  code,
  name: displayName,
  ratePpm,
  scope: chargeScope,
  isTaxable: z.boolean(),
  minimumGuests: z.number().int().min(1).nullable().optional(),
  fixedAmountMinor: z.number().int().min(0).nullable().optional(),
  sortOrder: z.number().int().min(0).optional(),
});

const updateChargeSchema = createChargeSchema.extend({
  id: identifier,
  isActive: z.boolean(),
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

  /* --- Tax rates ---------------------------------------------------------- */

  router.register(IPC_CHANNELS.SETTINGS_CREATE_TAX_SETTING, createTaxSchema, (payload) =>
    dependencies.settingsService.createTaxSetting(payload),
  );

  router.register(IPC_CHANNELS.SETTINGS_UPDATE_TAX_SETTING, updateTaxSchema, (payload) =>
    dependencies.settingsService.updateTaxSetting(payload),
  );

  /* --- Service charges ----------------------------------------------------- */

  router.register(IPC_CHANNELS.SETTINGS_CREATE_SERVICE_CHARGE, createChargeSchema, (payload) =>
    dependencies.settingsService.createServiceCharge(payload),
  );

  router.register(IPC_CHANNELS.SETTINGS_UPDATE_SERVICE_CHARGE, updateChargeSchema, (payload) =>
    dependencies.settingsService.updateServiceCharge(payload),
  );
}
