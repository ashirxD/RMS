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

/**
 * A stored media reference, as returned by `media:save-image`.
 *
 * Bounded but not pattern-matched, matching `menu.handlers.ts`: `MediaService`
 * is the authority on what a valid reference is, and it refuses anything
 * escaping the media root.
 */
const mediaPath = z.string().trim().max(500).nullable().optional();

/*
 * Sprint 3A fields must be declared here or Zod silently strips them.
 *
 * `z.object()` drops unknown keys by default, and every one of these is
 * optional — so an omitted declaration does not fail the parse, it quietly
 * deletes the value on its way to `SettingsService`, where "absent" then means
 * "preserve what is stored". The field becomes unreachable from the renderer
 * with nothing failing anywhere. TypeScript cannot catch it either: the
 * stripped output is still assignable to `UpdateRestaurantSettingsInput`.
 *
 * This is the same defect the 3A.5 runtime test found in `menu.handlers.ts`
 * (see `docs/sprints/sprint-3a-5-ipc-audit.md` §10); it was fixed there and
 * missed here.
 *
 * `.optional()` wraps each one so an omitted key still reaches the service as
 * `undefined` — which is what its `!== undefined` checks read as "preserve" —
 * while an explicit `null` clears the stored value.
 */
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
  /* --- Sprint 3A fields; see the note above -------------------------------- */
  branchName: optionalText.optional(),
  logoPath: mediaPath,
  whatsappNumber: optionalText.optional(),
  ntn: optionalText.optional(),
  isActive: z.boolean().optional(),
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
