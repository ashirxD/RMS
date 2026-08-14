import { z } from 'zod';

import { IPC_CHANNELS, ORDER_TYPES, PAYMENT_METHODS, UI_THEMES } from '@rms/shared-types';

import type { SystemSettingsService } from '@/services/system-settings/system-settings.service';

import type { IpcRouter } from '../ipc-router';

/**
 * Every field optional: `update` is a partial patch that writes only the keys
 * supplied. The service re-validates and applies its own defaults, so this is
 * a shape gate rather than the authority on what a valid setting is.
 */
const updateSchema = z.object({
  defaultOrderType: z
    .enum([ORDER_TYPES.DINE_IN, ORDER_TYPES.TAKEAWAY, ORDER_TYPES.DELIVERY])
    .optional(),
  defaultPaymentMethod: z
    .enum([PAYMENT_METHODS.CASH, PAYMENT_METHODS.CARD, PAYMENT_METHODS.HOUSE_USE])
    .optional(),
  autoPrint: z.boolean().optional(),
  askBeforePrint: z.boolean().optional(),
  receiptCopies: z.number().int().optional(),
  openCashDrawer: z.boolean().optional(),
  allowDiscounts: z.boolean().optional(),
  allowNegativeInventory: z.boolean().optional(),
  theme: z.enum([UI_THEMES.LIGHT, UI_THEMES.DARK, UI_THEMES.SYSTEM]).optional(),
  // Bounded so a runaway payload cannot be persisted as JSON in one cell.
  keyboardShortcuts: z.record(z.string().max(64), z.string().max(64)).optional(),
  language: z.string().trim().min(2).max(35).optional(),
});

export interface SystemSettingsHandlerDependencies {
  readonly systemSettingsService: SystemSettingsService;
}

export function registerSystemSettingsHandlers(
  router: IpcRouter,
  dependencies: SystemSettingsHandlerDependencies,
): void {
  router.register(IPC_CHANNELS.SYSTEM_SETTINGS_GET_ALL, z.undefined(), () =>
    dependencies.systemSettingsService.getAll(),
  );

  router.register(IPC_CHANNELS.SYSTEM_SETTINGS_UPDATE, updateSchema, (payload) =>
    dependencies.systemSettingsService.update(payload),
  );
}
