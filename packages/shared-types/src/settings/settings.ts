import type { CurrencyCode } from '../money/money';

/**
 * Which order types a tax or charge applies to.
 *
 * Jurisdictions routinely tax eat-in and takeaway differently, and a service
 * charge is normally dine-in only.
 */
export const CHARGE_SCOPES = {
  ALL: 'all',
  DINE_IN: 'dine_in',
  TAKEAWAY: 'takeaway',
  DELIVERY: 'delivery',
} as const;

export type ChargeScope = (typeof CHARGE_SCOPES)[keyof typeof CHARGE_SCOPES];

/**
 * Owner-facing business identity and trading configuration.
 *
 * Exactly one of these exists per installation, enforced by the schema.
 * Distinct from `system_settings`, which is operational state the application
 * manages rather than configuration an owner edits.
 */
export interface RestaurantSettingsDto {
  readonly id: string;
  readonly name: string;
  readonly legalName: string | null;
  readonly addressLine1: string | null;
  readonly addressLine2: string | null;
  readonly city: string | null;
  readonly postalCode: string | null;
  readonly countryCode: string | null;
  readonly phone: string | null;
  readonly email: string | null;
  readonly taxRegistrationNumber: string | null;
  /** The single currency this till trades in. Its exponent is derived. */
  readonly currency: CurrencyCode;
  /** BCP-47, for number and date presentation only. */
  readonly locale: string;
  /** IANA zone, for shift boundaries and reporting. */
  readonly timezone: string;
  readonly receiptHeader: string | null;
  readonly receiptFooter: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
  /** Distinct from `name` — the old incumbent system's branch selector shows
   * this is a real concept even though this schema keeps one row per till. */
  readonly branchName: string | null;
  readonly logoPath: string | null;
  readonly whatsappNumber: string | null;
  /** Pakistan's National Tax Number — distinct from `taxRegistrationNumber`. */
  readonly ntn: string | null;
  /** Whether the business is currently trading. No enforcement point yet. */
  readonly isActive: boolean;
}

export interface UpdateRestaurantSettingsInput {
  readonly name: string;
  readonly legalName: string | null;
  readonly addressLine1: string | null;
  readonly addressLine2: string | null;
  readonly city: string | null;
  readonly postalCode: string | null;
  readonly countryCode: string | null;
  readonly phone: string | null;
  readonly email: string | null;
  readonly taxRegistrationNumber: string | null;
  readonly currency: CurrencyCode;
  readonly locale: string;
  readonly timezone: string;
  readonly receiptHeader: string | null;
  readonly receiptFooter: string | null;
  /*
   * Sprint 3A fields are optional (`| undefined`), not required, so the
   * currently-shipped `settings:update-restaurant` IPC payload — whose Zod
   * schema does not send them yet — stays assignable to this contract. The
   * service preserves the existing stored value for any field a caller omits.
   */
  readonly branchName?: string | null | undefined;
  readonly logoPath?: string | null | undefined;
  readonly whatsappNumber?: string | null | undefined;
  readonly ntn?: string | null | undefined;
  readonly isActive?: boolean | undefined;
}

/**
 * Optional fields spell `| undefined` for the same reason `CreateMenuItemInput`
 * does — a Zod `.optional()` produces an explicit `undefined`, not merely an
 * absent key, under `exactOptionalPropertyTypes`.
 */
export interface CreateTaxSettingInput {
  readonly code: string;
  readonly name: string;
  /** Parts per million. 200_000 ppm = 20%. */
  readonly ratePpm: number;
  readonly isInclusive: boolean;
  readonly scope: ChargeScope;
  readonly sortOrder?: number | undefined;
}

export interface UpdateTaxSettingInput extends CreateTaxSettingInput {
  readonly id: string;
  readonly isActive: boolean;
}

export interface CreateServiceChargeInput {
  readonly code: string;
  readonly name: string;
  /** Parts per million of the order subtotal. */
  readonly ratePpm: number;
  readonly scope: ChargeScope;
  readonly isTaxable: boolean;
  readonly minimumGuests?: number | null | undefined;
  readonly fixedAmountMinor?: number | null | undefined;
  readonly sortOrder?: number | undefined;
}

export interface UpdateServiceChargeInput extends CreateServiceChargeInput {
  readonly id: string;
  readonly isActive: boolean;
}

export interface TaxSettingDto {
  readonly id: string;
  readonly code: string;
  readonly name: string;
  /** Parts per million. 200_000 ppm = 20%. */
  readonly ratePpm: number;
  /** True when menu prices already include this tax. */
  readonly isInclusive: boolean;
  readonly scope: ChargeScope;
  readonly isActive: boolean;
  readonly sortOrder: number;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface ServiceChargeSettingDto {
  readonly id: string;
  readonly code: string;
  readonly name: string;
  /** Parts per million of the order subtotal. */
  readonly ratePpm: number;
  readonly scope: ChargeScope;
  /** Whether the charge is itself subject to tax. */
  readonly isTaxable: boolean;
  /** Auto-apply for parties at or above this size. `null` disables the rule. */
  readonly minimumGuests: number | null;
  readonly isActive: boolean;
  readonly sortOrder: number;
  readonly createdAt: string;
  readonly updatedAt: string;
  /**
   * A flat fee in minor units, alongside `ratePpm`. `null` means "use the
   * percentage rate" — a delivery fee is usually flat, a service charge is
   * usually a percentage, and one row shape serves both.
   */
  readonly fixedAmountMinor: number | null;
}

/** Everything the UI needs to render the settings screen in one round trip. */
export interface SettingsSnapshotDto {
  readonly restaurant: RestaurantSettingsDto;
  readonly taxes: readonly TaxSettingDto[];
  readonly serviceCharges: readonly ServiceChargeSettingDto[];
}
