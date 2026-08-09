import {
  APP_ERROR_CODES,
  CHARGE_SCOPES,
  type ChargeScope,
  type TaxSettingDto,
} from '@rms/shared-types';
import { AppError } from '@rms/shared-utils';

import type { Money, TaxSplit } from '../money/money';
import { Percentage } from '../money/percentage';
import { ROUNDING_MODES, type RoundingMode } from '../money/rounding';

interface TaxSettingState {
  readonly id: string;
  readonly code: string;
  readonly name: string;
  readonly ratePpm: number;
  readonly isInclusive: boolean;
  readonly scope: ChargeScope;
  readonly isActive: boolean;
  readonly sortOrder: number;
  readonly createdAt: string;
  readonly updatedAt: string;
}

/**
 * One tax rate.
 *
 * The rate is parts per million so that real jurisdictions are representable
 * exactly: New York City's 8.875% is 88_750 ppm, and California's 0.125%
 * district increments are 1_250 ppm. Basis points cannot express either.
 */
export class TaxSetting {
  #state: TaxSettingState;

  private constructor(state: TaxSettingState) {
    this.#state = state;
  }

  public static create(state: TaxSettingState): TaxSetting {
    if (!Percentage.isValidPpm(state.ratePpm)) {
      throw new AppError(
        APP_ERROR_CODES.SETTINGS_INVALID,
        'A tax rate must be between 0% and 100%.',
        { details: { code: state.code } },
      );
    }
    if (state.code.trim().length === 0) {
      throw new AppError(APP_ERROR_CODES.SETTINGS_INVALID, 'A tax code is required.');
    }
    return new TaxSetting(state);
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
  public get isInclusive(): boolean {
    return this.#state.isInclusive;
  }
  public get scope(): ChargeScope {
    return this.#state.scope;
  }
  public get isActive(): boolean {
    return this.#state.isActive;
  }

  /** Human-readable percentage, e.g. `8.875` for 88_750 ppm. */
  public get ratePercent(): number {
    return Percentage.toPercent(this.#state.ratePpm);
  }

  public appliesTo(scope: ChargeScope): boolean {
    return (
      this.#state.isActive &&
      (this.#state.scope === CHARGE_SCOPES.ALL || this.#state.scope === scope)
    );
  }

  public activate(updatedAt: string): TaxSetting {
    return new TaxSetting({ ...this.#state, isActive: true, updatedAt });
  }

  public deactivate(updatedAt: string): TaxSetting {
    return new TaxSetting({ ...this.#state, isActive: false, updatedAt });
  }

  /**
   * Split an amount into net and tax according to this rate.
   *
   * When the rate is inclusive the amount is a gross price and the split is
   * derived by subtraction so the two always sum back to it. When exclusive the
   * amount is net and the tax is added on top.
   *
   * Sprint 3 note: an order line must persist the rate and inclusivity applied
   * at sale time. Reporting must never join back to this live row — editing a
   * rate would otherwise silently rewrite the tax on historical sales.
   */
  public split(amount: Money, mode: RoundingMode = ROUNDING_MODES.HALF_UP): TaxSplit {
    if (this.#state.isInclusive) {
      return amount.extractInclusive(this.#state.ratePpm, mode);
    }
    return { net: amount, tax: amount.rateOf(this.#state.ratePpm, mode) };
  }

  public toDto(): TaxSettingDto {
    return { ...this.#state };
  }
}
