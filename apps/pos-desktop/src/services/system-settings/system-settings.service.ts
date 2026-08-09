import {
  APP_ERROR_CODES,
  ORDER_TYPES,
  PAYMENT_METHODS,
  UI_THEMES,
  type OrderType,
  type PaymentMethod,
  type SystemSettingsDto,
  type UiTheme,
  type UpdateSystemSettingsInput,
} from '@rms/shared-types';
import { AppError, nowIso } from '@rms/shared-utils';

import type { Logger } from '@/electron/main/logging/logger';
import type { SystemSettingRepository } from '@/repositories/settings.repository';

import type { TransactionService } from '../sqlite/transaction.service';

export interface SystemSettingsServiceDependencies {
  readonly systemSettings: SystemSettingRepository;
  readonly transactions: TransactionService;
  readonly logger: Logger;
}

export interface SystemSettingsService {
  /** Every operational preference, with typed defaults for keys never written. */
  getAll(): SystemSettingsDto;
  /** Write only the keys supplied; leave the rest as stored. Returns the new full state. */
  update(input: UpdateSystemSettingsInput): SystemSettingsDto;
}

/**
 * Well-known keys in the generic `system_settings` KV store, owned by this
 * service. Grouped by area (`pos.*`, `printing.*`, `ui.*`, `inventory.*`), the
 * vocabulary defined in sprint-3a-design.md §5.8.
 */
const KEYS = {
  defaultOrderType: 'pos.default_order_type',
  defaultPaymentMethod: 'pos.default_payment_method',
  autoPrint: 'printing.auto_print',
  askBeforePrint: 'printing.ask_before_print',
  receiptCopies: 'printing.receipt_copies',
  openCashDrawer: 'printing.open_cash_drawer',
  allowDiscounts: 'pos.allow_discounts',
  allowNegativeInventory: 'inventory.allow_negative',
  theme: 'ui.theme',
  keyboardShortcuts: 'pos.keyboard_shortcuts',
  language: 'ui.language',
} as const;

/**
 * Sane values for a fresh install, so no seed row per key is needed — an unset
 * key reads as its default rather than as absent. A stored value that is somehow
 * invalid (a hand-edited database, a removed enum member) also falls back here
 * rather than surfacing a corrupt setting to the sale screen.
 */
const DEFAULTS: SystemSettingsDto = {
  defaultOrderType: ORDER_TYPES.DINE_IN,
  defaultPaymentMethod: PAYMENT_METHODS.CASH,
  autoPrint: true,
  askBeforePrint: false,
  receiptCopies: 1,
  openCashDrawer: false,
  allowDiscounts: true,
  allowNegativeInventory: false,
  theme: UI_THEMES.SYSTEM,
  keyboardShortcuts: {},
  language: 'en',
};

const MIN_RECEIPT_COPIES = 1;
const MAX_RECEIPT_COPIES = 9;

const ORDER_TYPE_VALUES: readonly string[] = Object.values(ORDER_TYPES);
const PAYMENT_METHOD_VALUES: readonly string[] = Object.values(PAYMENT_METHODS);
const UI_THEME_VALUES: readonly string[] = Object.values(UI_THEMES);

export function createSystemSettingsService(
  dependencies: SystemSettingsServiceDependencies,
): SystemSettingsService {
  const logger = dependencies.logger.child('system-settings');
  const repo = dependencies.systemSettings;

  function readEnum<T extends string>(key: string, allowed: readonly string[], fallback: T): T {
    const raw = repo.getString(key);
    return raw !== null && allowed.includes(raw) ? (raw as T) : fallback;
  }

  function readReceiptCopies(): number {
    const raw = repo.getNumber(KEYS.receiptCopies);
    if (
      raw === null ||
      !Number.isInteger(raw) ||
      raw < MIN_RECEIPT_COPIES ||
      raw > MAX_RECEIPT_COPIES
    ) {
      return DEFAULTS.receiptCopies;
    }
    return raw;
  }

  function readShortcuts(): Record<string, string> {
    const raw = repo.getString(KEYS.keyboardShortcuts);
    if (raw === null) {
      return { ...DEFAULTS.keyboardShortcuts };
    }
    try {
      const parsed: unknown = JSON.parse(raw);
      return isStringRecord(parsed) ? parsed : { ...DEFAULTS.keyboardShortcuts };
    } catch {
      return { ...DEFAULTS.keyboardShortcuts };
    }
  }

  function getAll(): SystemSettingsDto {
    return {
      defaultOrderType: readEnum<OrderType>(
        KEYS.defaultOrderType,
        ORDER_TYPE_VALUES,
        DEFAULTS.defaultOrderType,
      ),
      defaultPaymentMethod: readEnum<PaymentMethod>(
        KEYS.defaultPaymentMethod,
        PAYMENT_METHOD_VALUES,
        DEFAULTS.defaultPaymentMethod,
      ),
      autoPrint: repo.getBoolean(KEYS.autoPrint) ?? DEFAULTS.autoPrint,
      askBeforePrint: repo.getBoolean(KEYS.askBeforePrint) ?? DEFAULTS.askBeforePrint,
      receiptCopies: readReceiptCopies(),
      openCashDrawer: repo.getBoolean(KEYS.openCashDrawer) ?? DEFAULTS.openCashDrawer,
      allowDiscounts: repo.getBoolean(KEYS.allowDiscounts) ?? DEFAULTS.allowDiscounts,
      allowNegativeInventory:
        repo.getBoolean(KEYS.allowNegativeInventory) ?? DEFAULTS.allowNegativeInventory,
      theme: readEnum<UiTheme>(KEYS.theme, UI_THEME_VALUES, DEFAULTS.theme),
      keyboardShortcuts: readShortcuts(),
      language: repo.getString(KEYS.language) ?? DEFAULTS.language,
    };
  }

  return {
    getAll,

    update(input: UpdateSystemSettingsInput): SystemSettingsDto {
      // Validate the whole patch before writing anything, so a bad field never
      // leaves a half-applied update behind.
      assertValid(input);

      const now = nowIso();
      dependencies.transactions.run(() => {
        if (input.defaultOrderType !== undefined) {
          repo.setString(KEYS.defaultOrderType, input.defaultOrderType, now);
        }
        if (input.defaultPaymentMethod !== undefined) {
          repo.setString(KEYS.defaultPaymentMethod, input.defaultPaymentMethod, now);
        }
        if (input.autoPrint !== undefined) {
          repo.setBoolean(KEYS.autoPrint, input.autoPrint, now);
        }
        if (input.askBeforePrint !== undefined) {
          repo.setBoolean(KEYS.askBeforePrint, input.askBeforePrint, now);
        }
        if (input.receiptCopies !== undefined) {
          repo.setNumber(KEYS.receiptCopies, input.receiptCopies, now);
        }
        if (input.openCashDrawer !== undefined) {
          repo.setBoolean(KEYS.openCashDrawer, input.openCashDrawer, now);
        }
        if (input.allowDiscounts !== undefined) {
          repo.setBoolean(KEYS.allowDiscounts, input.allowDiscounts, now);
        }
        if (input.allowNegativeInventory !== undefined) {
          repo.setBoolean(KEYS.allowNegativeInventory, input.allowNegativeInventory, now);
        }
        if (input.theme !== undefined) {
          repo.setString(KEYS.theme, input.theme, now);
        }
        if (input.keyboardShortcuts !== undefined) {
          repo.set(KEYS.keyboardShortcuts, JSON.stringify(input.keyboardShortcuts), 'json', now);
        }
        if (input.language !== undefined) {
          repo.setString(KEYS.language, input.language.trim(), now);
        }
      });

      logger.info('System settings updated');
      return getAll();
    },
  };
}

function assertValid(input: UpdateSystemSettingsInput): void {
  if (input.defaultOrderType !== undefined && !ORDER_TYPE_VALUES.includes(input.defaultOrderType)) {
    throw new AppError(APP_ERROR_CODES.SETTINGS_INVALID, 'That order type is not recognised.');
  }
  if (
    input.defaultPaymentMethod !== undefined &&
    !PAYMENT_METHOD_VALUES.includes(input.defaultPaymentMethod)
  ) {
    throw new AppError(APP_ERROR_CODES.SETTINGS_INVALID, 'That payment method is not recognised.');
  }
  if (input.theme !== undefined && !UI_THEME_VALUES.includes(input.theme)) {
    throw new AppError(APP_ERROR_CODES.SETTINGS_INVALID, 'That theme is not recognised.');
  }
  if (
    input.receiptCopies !== undefined &&
    (!Number.isInteger(input.receiptCopies) ||
      input.receiptCopies < MIN_RECEIPT_COPIES ||
      input.receiptCopies > MAX_RECEIPT_COPIES)
  ) {
    throw new AppError(
      APP_ERROR_CODES.SETTINGS_INVALID,
      `Receipt copies must be a whole number between ${String(MIN_RECEIPT_COPIES)} and ${String(MAX_RECEIPT_COPIES)}.`,
    );
  }
  if (input.keyboardShortcuts !== undefined && !isStringRecord(input.keyboardShortcuts)) {
    throw new AppError(APP_ERROR_CODES.SETTINGS_INVALID, 'The keyboard shortcuts are not valid.');
  }
}

function isStringRecord(value: unknown): value is Record<string, string> {
  return (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value) &&
    Object.values(value).every((entry) => typeof entry === 'string')
  );
}
