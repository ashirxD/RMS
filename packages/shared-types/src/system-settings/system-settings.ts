/**
 * Operational POS preferences, exposed as one typed object.
 *
 * These are persisted in the generic `system_settings` key/value store (each
 * field under a well-known key owned by `SystemSettingsService`), but the UI and
 * IPC see this flat, typed shape rather than raw string values — the same way
 * `SettingsSnapshotDto` hides the row layout of the settings tables.
 *
 * Several fields are captured now but have no live consumer yet (keyboard
 * shortcuts, allow-negative-inventory, language): the value is stored so a later
 * sprint's screen has it, exactly as `printers.is_active` shipped before any
 * print service existed. See sprint-3a-design.md §5.8.
 */

export const ORDER_TYPES = {
  DINE_IN: 'dine_in',
  TAKEAWAY: 'takeaway',
  DELIVERY: 'delivery',
} as const;

export type OrderType = (typeof ORDER_TYPES)[keyof typeof ORDER_TYPES];

export const PAYMENT_METHODS = {
  CASH: 'cash',
  CARD: 'card',
  HOUSE_USE: 'house_use',
} as const;

export type PaymentMethod = (typeof PAYMENT_METHODS)[keyof typeof PAYMENT_METHODS];

export const UI_THEMES = {
  LIGHT: 'light',
  DARK: 'dark',
  SYSTEM: 'system',
} as const;

export type UiTheme = (typeof UI_THEMES)[keyof typeof UI_THEMES];

export interface SystemSettingsDto {
  readonly defaultOrderType: OrderType;
  readonly defaultPaymentMethod: PaymentMethod;
  readonly autoPrint: boolean;
  readonly askBeforePrint: boolean;
  /** Default number of receipt copies. Bounded 1..9, matching `printers.copies`. */
  readonly receiptCopies: number;
  readonly openCashDrawer: boolean;
  readonly allowDiscounts: boolean;
  readonly allowNegativeInventory: boolean;
  readonly theme: UiTheme;
  /** Action → key binding. Captured only this sprint; no live consumer yet. */
  readonly keyboardShortcuts: Record<string, string>;
  /** BCP-47-ish language tag, e.g. `en` / `ur`. Captured only this sprint. */
  readonly language: string;
}

/**
 * Every field optional (`| undefined`): `update` is a partial patch that writes
 * only the keys supplied and leaves the rest untouched.
 */
export interface UpdateSystemSettingsInput {
  readonly defaultOrderType?: OrderType | undefined;
  readonly defaultPaymentMethod?: PaymentMethod | undefined;
  readonly autoPrint?: boolean | undefined;
  readonly askBeforePrint?: boolean | undefined;
  readonly receiptCopies?: number | undefined;
  readonly openCashDrawer?: boolean | undefined;
  readonly allowDiscounts?: boolean | undefined;
  readonly allowNegativeInventory?: boolean | undefined;
  readonly theme?: UiTheme | undefined;
  readonly keyboardShortcuts?: Record<string, string> | undefined;
  readonly language?: string | undefined;
}
