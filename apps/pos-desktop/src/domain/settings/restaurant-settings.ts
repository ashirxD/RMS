import {
  APP_ERROR_CODES,
  isSupportedCurrency,
  type CurrencyCode,
  type RestaurantSettingsDto,
} from '@rms/shared-types';
import { AppError } from '@rms/shared-utils';

import { Money } from '../money/money';
import { PhoneNumber } from './phone-number';

interface RestaurantSettingsState {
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
  readonly currency: CurrencyCode;
  readonly locale: string;
  readonly timezone: string;
  readonly receiptHeader: string | null;
  readonly receiptFooter: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly branchName: string | null;
  readonly logoPath: string | null;
  readonly whatsappNumber: string | null;
  readonly ntn: string | null;
  readonly isActive: boolean;
}

const MAX_RECEIPT_TEXT_LENGTH = 1000;
const MAX_BRANCH_NAME_LENGTH = 80;
const MIN_TAX_IDENTIFIER_LENGTH = 3;
const MAX_TAX_IDENTIFIER_LENGTH = 32;
/** Permissive on purpose: STRN, GSTIN, VAT and ABN formats all differ by country. */
const TAX_IDENTIFIER_PATTERN = /^[A-Za-z0-9\-\s]+$/;

/**
 * True when ICU recognises the identifier — IANA Link (alias) names included.
 *
 * Constructing the formatter *is* the check: ICU throws `RangeError` for an
 * unknown zone and succeeds for every real one. The instance is discarded.
 */
function isKnownTimeZone(timezone: string): boolean {
  try {
    new Intl.DateTimeFormat('en-GB', { timeZone: timezone });
    return true;
  } catch {
    return false;
  }
}

/**
 * The trading configuration of this installation. Exactly one exists.
 *
 * Holding the currency here — and only here — is what lets every `Money` in the
 * system derive its scale from a single value rather than carrying one that can
 * disagree.
 */
export class RestaurantSettings {
  #state: RestaurantSettingsState;

  private constructor(state: RestaurantSettingsState) {
    this.#state = state;
  }

  public static create(state: RestaurantSettingsState): RestaurantSettings {
    RestaurantSettings.assertValidName(state.name);
    RestaurantSettings.assertValidCurrency(state.currency);
    RestaurantSettings.assertValidLocale(state.locale);
    RestaurantSettings.assertValidTimezone(state.timezone);
    RestaurantSettings.assertValidPhoneNumber(state.phone, 'phone number');
    RestaurantSettings.assertValidPhoneNumber(state.whatsappNumber, 'WhatsApp number');
    RestaurantSettings.assertValidReceiptText(state.receiptHeader, 'receipt header');
    RestaurantSettings.assertValidReceiptText(state.receiptFooter, 'receipt footer');
    RestaurantSettings.assertValidTaxIdentifier(
      state.taxRegistrationNumber,
      'tax registration number',
    );
    RestaurantSettings.assertValidTaxIdentifier(state.ntn, 'NTN');
    RestaurantSettings.assertValidBranchName(state.branchName);
    return new RestaurantSettings(state);
  }

  public static assertValidName(name: string): void {
    if (name.trim().length === 0) {
      throw new AppError(APP_ERROR_CODES.SETTINGS_INVALID, 'The restaurant name is required.');
    }
  }

  public static assertValidCurrency(currency: string): void {
    if (!isSupportedCurrency(currency)) {
      throw new AppError(
        APP_ERROR_CODES.SETTINGS_INVALID,
        'That currency is not supported by this installation.',
        { details: { currency } },
      );
    }
  }

  public static assertValidLocale(locale: string): void {
    if (locale.trim().length === 0) {
      throw new AppError(APP_ERROR_CODES.SETTINGS_INVALID, 'A display locale is required.');
    }
  }

  /**
   * Validated against the IANA zones this installation's runtime knows, by
   * asking ICU directly rather than by matching a list.
   *
   * Deliberately **not** `Intl.supportedValuesOf('timeZone')`, which this
   * originally used. ECMA-402 defines that as the set of *canonical* zone
   * identifiers, and it excludes every IANA Link (alias) name — so it rejects
   * `UTC` (the value a fresh install seeds), `GMT`, `US/Eastern`, and
   * `Asia/Kolkata`, which matters directly for this product's market. All of
   * those are legitimate identifiers every date API accepts.
   *
   * This is still ICU-backed IANA validation, not a loose string check: a
   * genuinely unknown zone raises `RangeError` and is rejected.
   */
  public static assertValidTimezone(timezone: string): void {
    if (timezone.trim().length === 0 || !isKnownTimeZone(timezone)) {
      throw new AppError(APP_ERROR_CODES.SETTINGS_INVALID, 'That time zone is not recognised.');
    }
  }

  public static assertValidPhoneNumber(value: string | null, label: string): void {
    if (value === null) {
      return;
    }
    if (!PhoneNumber.isValid(value)) {
      throw new AppError(APP_ERROR_CODES.SETTINGS_INVALID, `That ${label} is not valid.`);
    }
  }

  public static assertValidReceiptText(value: string | null, label: string): void {
    if (value !== null && value.length > MAX_RECEIPT_TEXT_LENGTH) {
      throw new AppError(
        APP_ERROR_CODES.SETTINGS_INVALID,
        `The ${label} must be ${String(MAX_RECEIPT_TEXT_LENGTH)} characters or fewer.`,
      );
    }
  }

  /**
   * Loose on purpose. Sales-tax registration numbers vary by jurisdiction —
   * Pakistan's STRN, India's GSTIN, a UK VAT number — and this installation
   * supports 30 currencies' worth of them, so no single fixed pattern fits.
   * Used for both `taxRegistrationNumber` and `ntn`, which are the same kind
   * of identifier.
   */
  public static assertValidTaxIdentifier(value: string | null, label: string): void {
    if (value === null) {
      return;
    }
    const trimmed = value.trim();
    if (
      trimmed.length < MIN_TAX_IDENTIFIER_LENGTH ||
      trimmed.length > MAX_TAX_IDENTIFIER_LENGTH ||
      !TAX_IDENTIFIER_PATTERN.test(trimmed)
    ) {
      throw new AppError(APP_ERROR_CODES.SETTINGS_INVALID, `That ${label} is not valid.`);
    }
  }

  public static assertValidBranchName(branchName: string | null): void {
    if (branchName === null) {
      return;
    }
    const trimmed = branchName.trim();
    if (trimmed.length === 0 || trimmed.length > MAX_BRANCH_NAME_LENGTH) {
      throw new AppError(
        APP_ERROR_CODES.SETTINGS_INVALID,
        `A branch name must be between 1 and ${String(MAX_BRANCH_NAME_LENGTH)} characters.`,
      );
    }
  }

  public get id(): string {
    return this.#state.id;
  }
  public get name(): string {
    return this.#state.name;
  }
  public get currency(): CurrencyCode {
    return this.#state.currency;
  }
  public get locale(): string {
    return this.#state.locale;
  }
  public get timezone(): string {
    return this.#state.timezone;
  }

  /** Build a zero amount in this installation's currency. */
  public zeroMoney(): Money {
    return Money.zero(this.#state.currency);
  }

  /** Interpret a stored minor-unit integer in this installation's currency. */
  public money(amountMinor: number): Money {
    return Money.of(amountMinor, this.#state.currency);
  }

  public formatMoney(amount: Money): string {
    return amount.format(this.#state.locale);
  }

  public toDto(): RestaurantSettingsDto {
    return { ...this.#state };
  }
}
