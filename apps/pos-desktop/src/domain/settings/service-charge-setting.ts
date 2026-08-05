import {
  APP_ERROR_CODES,
  CHARGE_SCOPES,
  RATE_SCALE_PPM,
  type ChargeScope,
  type ServiceChargeSettingDto,
} from '@rms/shared-types';
import { AppError } from '@rms/shared-utils';

import type { Money } from '../money/money';
import { ROUNDING_MODES, type RoundingMode } from '../money/rounding';

interface ServiceChargeSettingState {
  readonly id: string;
  readonly code: string;
  readonly name: string;
  readonly ratePpm: number;
  readonly scope: ChargeScope;
  readonly isTaxable: boolean;
  readonly minimumGuests: number | null;
  readonly isActive: boolean;
  readonly sortOrder: number;
  readonly createdAt: string;
  readonly updatedAt: string;
  /** A flat fee in minor units. `null` means "use `ratePpm`" instead. */
  readonly fixedAmountMinor: number | null;
}

/**
 * A percentage charge added to an order: service charge, delivery fee,
 * packaging charge.
 *
 * Multi-row rather than a singleton because a restaurant genuinely levies more
 * than one, each with different applicability — a delivery fee must not apply
 * to a dine-in ticket.
 */
export class ServiceChargeSetting {
  #state: ServiceChargeSettingState;

  private constructor(state: ServiceChargeSettingState) {
    this.#state = state;
  }

  public static create(state: ServiceChargeSettingState): ServiceChargeSetting {
    if (
      !Number.isSafeInteger(state.ratePpm) ||
      state.ratePpm < 0 ||
      state.ratePpm > RATE_SCALE_PPM
    ) {
      throw new AppError(
        APP_ERROR_CODES.SETTINGS_INVALID,
        'A service charge rate must be between 0% and 100%.',
        { details: { code: state.code } },
      );
    }
    if (
      state.minimumGuests !== null &&
      (!Number.isSafeInteger(state.minimumGuests) || state.minimumGuests < 1)
    ) {
      throw new AppError(
        APP_ERROR_CODES.SETTINGS_INVALID,
        'A minimum party size must be a whole number of one or more.',
      );
    }
    if (
      state.fixedAmountMinor !== null &&
      (!Number.isSafeInteger(state.fixedAmountMinor) || state.fixedAmountMinor < 0)
    ) {
      throw new AppError(
        APP_ERROR_CODES.SETTINGS_INVALID,
        'A fixed charge amount cannot be negative.',
      );
    }
    return new ServiceChargeSetting(state);
  }

  public get id(): string {
    return this.#state.id;
  }
  public get code(): string {
    return this.#state.code;
  }
  public get name(): string {
    return this.#state.name;
  }
  public get ratePpm(): number {
    return this.#state.ratePpm;
  }
  public get isTaxable(): boolean {
    return this.#state.isTaxable;
  }
  public get minimumGuests(): number | null {
    return this.#state.minimumGuests;
  }
  public get isActive(): boolean {
    return this.#state.isActive;
  }
  public get fixedAmountMinor(): number | null {
    return this.#state.fixedAmountMinor;
  }

  public get ratePercent(): number {
    return this.#state.ratePpm / (RATE_SCALE_PPM / 100);
  }

  public appliesTo(scope: ChargeScope, guestCount: number | null): boolean {
    if (!this.#state.isActive) {
      return false;
    }
    if (this.#state.scope !== CHARGE_SCOPES.ALL && this.#state.scope !== scope) {
      return false;
    }
    if (this.#state.minimumGuests === null) {
      return true;
    }
    return guestCount !== null && guestCount >= this.#state.minimumGuests;
  }

  // Does not yet branch on `fixedAmountMinor` — no order/total calculation
  // consumes this method yet, so the fixed-vs-percentage choice is deferred to
  // whichever sprint builds that caller.
  public chargeOn(subtotal: Money, mode: RoundingMode = ROUNDING_MODES.HALF_UP): Money {
    return subtotal.rateOf(this.#state.ratePpm, mode);
  }

  public toDto(): ServiceChargeSettingDto {
    return { ...this.#state };
  }
}
