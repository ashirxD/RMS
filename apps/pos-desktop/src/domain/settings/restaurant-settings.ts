import {
  APP_ERROR_CODES,
  isSupportedCurrency,
  type CurrencyCode,
  type RestaurantSettingsDto,
} from '@rms/shared-types';
import { AppError } from '@rms/shared-utils';

import { Money } from '../money/money';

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
    if (!isSupportedCurrency(state.currency)) {
      throw new AppError(
        APP_ERROR_CODES.SETTINGS_INVALID,
        'That currency is not supported by this installation.',
        { details: { currency: state.currency } },
      );
    }
    if (state.locale.trim().length === 0) {
      throw new AppError(APP_ERROR_CODES.SETTINGS_INVALID, 'A display locale is required.');
    }
    if (state.timezone.trim().length === 0) {
      throw new AppError(APP_ERROR_CODES.SETTINGS_INVALID, 'A time zone is required.');
    }
    return new RestaurantSettings(state);
  }

  public static assertValidName(name: string): void {
    if (name.trim().length === 0) {
      throw new AppError(APP_ERROR_CODES.SETTINGS_INVALID, 'The restaurant name is required.');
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
