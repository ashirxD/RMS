import {
  APP_ERROR_CODES,
  CURRENCY_EXPONENTS,
  isSupportedCurrency,
  RATE_SCALE_PPM,
  type CurrencyCode,
  type MoneyDto,
} from '@rms/shared-types';
import { AppError } from '@rms/shared-utils';

import { mulDiv, ROUNDING_MODES, type RoundingMode } from './rounding';

/** Net and tax components of a tax-inclusive amount. Always sums to the gross. */
export interface TaxSplit {
  readonly net: Money;
  readonly tax: Money;
}

/**
 * An immutable monetary amount in integer minor units.
 *
 * ## Why the state is in `#private` fields
 *
 * Not stylistic. TypeScript is structural, so a class with public
 * `amountMinor` / `currency` fields is assignable to `MoneyDto` — meaning a
 * handler that forgets `.toDto()` compiles cleanly, crosses IPC, silently loses
 * its prototype in the structured clone, and renders `NaN` on the till.
 * `#private` fields make `Money` structurally incompatible with `MoneyDto`, so
 * that mistake is a compile error instead.
 *
 * ## Why there is no exponent on the instance
 *
 * ISO 4217 already fixes the exponent per currency. Carrying it per instance
 * would let two amounts share a currency and disagree on scale, which is a 10x
 * error with no exception. It is derived from {@link CURRENCY_EXPONENTS}.
 */
export class Money {
  #amountMinor: number;
  #currency: CurrencyCode;

  private constructor(amountMinor: number, currency: CurrencyCode) {
    this.#amountMinor = amountMinor;
    this.#currency = currency;
  }

  /* --- Construction ------------------------------------------------------ */

  public static of(amountMinor: number, currency: CurrencyCode): Money {
    if (!Number.isSafeInteger(amountMinor)) {
      throw new AppError(
        APP_ERROR_CODES.DOMAIN_INVARIANT_VIOLATED,
        'A monetary amount must be a whole number of minor units.',
        { details: { received: typeof amountMinor } },
      );
    }
    if (!isSupportedCurrency(currency)) {
      throw new AppError(
        APP_ERROR_CODES.DOMAIN_INVARIANT_VIOLATED,
        'That currency is not supported by this installation.',
        { details: { currency } },
      );
    }
    return new Money(amountMinor, currency);
  }

  public static zero(currency: CurrencyCode): Money {
    return Money.of(0, currency);
  }

  public static fromDto(dto: MoneyDto): Money {
    return Money.of(dto.amountMinor, dto.currency);
  }

  /** Sum a list, returning zero in `currency` when the list is empty. */
  public static sum(amounts: readonly Money[], currency: CurrencyCode): Money {
    return amounts.reduce<Money>((total, amount) => total.add(amount), Money.zero(currency));
  }

  /* --- Accessors --------------------------------------------------------- */

  public get amountMinor(): number {
    return this.#amountMinor;
  }

  public get currency(): CurrencyCode {
    return this.#currency;
  }

  /** Number of decimal places this currency uses. Derived, never stored. */
  public get exponent(): number {
    return CURRENCY_EXPONENTS[this.#currency];
  }

  /* --- Arithmetic -------------------------------------------------------- */

  public add(other: Money): Money {
    this.#assertSameCurrency(other);
    return Money.of(this.#amountMinor + other.#amountMinor, this.#currency);
  }

  public subtract(other: Money): Money {
    this.#assertSameCurrency(other);
    return Money.of(this.#amountMinor - other.#amountMinor, this.#currency);
  }

  public negate(): Money {
    return Money.of(-this.#amountMinor, this.#currency);
  }

  /** Multiply by a whole number, typically an item quantity. Exact. */
  public multiply(factor: number): Money {
    if (!Number.isSafeInteger(factor)) {
      throw new AppError(
        APP_ERROR_CODES.DOMAIN_INVARIANT_VIOLATED,
        'Use scaleBy() for a fractional quantity; multiply() takes whole units only.',
      );
    }
    return Money.of(mulDiv(this.#amountMinor, factor, 1, ROUNDING_MODES.DOWN), this.#currency);
  }

  /**
   * Scale by a fraction expressed as two integers.
   *
   * This is how a weighed item is priced: 0.5 kg at £12.99/kg is
   * `price.scaleBy(500, 1000, HALF_UP)`. Expressing the quantity as a scaled
   * integer keeps the float that ADR 0005 bans out of the calculation entirely.
   */
  public scaleBy(
    numerator: number,
    denominator: number,
    mode: RoundingMode = ROUNDING_MODES.HALF_UP,
  ): Money {
    return Money.of(mulDiv(this.#amountMinor, numerator, denominator, mode), this.#currency);
  }

  /**
   * A rate of this amount, where the rate is in parts per million.
   *
   * This is the *exclusive* calculation — tax added on top of a net price. For
   * a price that already includes the tax, use {@link extractInclusive}.
   */
  public rateOf(ratePpm: number, mode: RoundingMode = ROUNDING_MODES.HALF_UP): Money {
    return Money.of(mulDiv(this.#amountMinor, ratePpm, RATE_SCALE_PPM, mode), this.#currency);
  }

  /**
   * Split a tax-inclusive amount into net and tax.
   *
   * Exactly one side is rounded and the other is derived by subtraction, so
   * `net.add(tax)` is *always* this amount. Rounding both independently does
   * not hold: at 20% on a gross of 201, net is 167.5 and tax is 33.5, and every
   * half-mode rounds both up to 168 + 34 = 202 — a receipt line that does not
   * equal its own price.
   */
  public extractInclusive(ratePpm: number, mode: RoundingMode = ROUNDING_MODES.HALF_UP): TaxSplit {
    const net = Money.of(
      mulDiv(this.#amountMinor, RATE_SCALE_PPM, RATE_SCALE_PPM + ratePpm, mode),
      this.#currency,
    );
    return { net, tax: this.subtract(net) };
  }

  /**
   * Round to a multiple of the given number of minor units.
   *
   * Several markets round the cash total at payment: Switzerland, Canada and
   * Australia to 0.05, New Zealand to 0.10, Sweden to the whole krona. This
   * applies to the tender total, never per line, and the difference must be
   * recorded as an explicit rounding adjustment so the receipt still balances.
   */
  public roundToMultiple(
    multipleMinor: number,
    mode: RoundingMode = ROUNDING_MODES.HALF_UP,
  ): Money {
    if (!Number.isSafeInteger(multipleMinor) || multipleMinor <= 0) {
      throw new AppError(
        APP_ERROR_CODES.DOMAIN_INVARIANT_VIOLATED,
        'A cash rounding multiple must be a positive whole number of minor units.',
      );
    }
    const units = mulDiv(this.#amountMinor, 1, multipleMinor, mode);
    return Money.of(units * multipleMinor, this.#currency);
  }

  /**
   * Split this amount across weighted shares without losing or inventing a
   * minor unit. `sum(allocate(ratios)) === this` always holds.
   *
   * Uses floor division so the remainder is always non-negative — which is what
   * makes negative amounts (refunds, voids, comps, an order-level discount
   * spread across lines) come out right. The remainder is then distributed by
   * the largest-remainder method, restricted to shares with a non-zero ratio,
   * with index as a deterministic tie-break so a reprint splits identically.
   *
   * Distributing by index alone would be wrong twice over: it would put the
   * spare penny on a share explicitly weighted zero (an excluded or comped
   * line), and it would systematically bias the first line across thousands of
   * tickets.
   */
  public allocate(ratios: readonly number[]): readonly Money[] {
    if (ratios.length === 0) {
      throw new AppError(
        APP_ERROR_CODES.DOMAIN_INVARIANT_VIOLATED,
        'An amount cannot be split across zero shares.',
      );
    }
    if (ratios.some((ratio) => !Number.isSafeInteger(ratio) || ratio < 0)) {
      throw new AppError(
        APP_ERROR_CODES.DOMAIN_INVARIANT_VIOLATED,
        'Allocation weights must be whole numbers of zero or more.',
      );
    }

    const total = ratios.reduce((sum, ratio) => sum + ratio, 0);
    if (total === 0) {
      throw new AppError(
        APP_ERROR_CODES.DOMAIN_INVARIANT_VIOLATED,
        'Allocation weights cannot all be zero.',
      );
    }

    const shares = ratios.map((ratio) =>
      mulDiv(this.#amountMinor, ratio, total, ROUNDING_MODES.FLOOR),
    );
    const distributed = shares.reduce((sum, share) => sum + share, 0);
    // Floor division guarantees every share is at or below its exact value, so
    // the remainder is always non-negative — which is precisely what makes
    // negative amounts (refunds, voids, an order-level discount spread across
    // lines) come out right without a special case.
    let remainder = this.#amountMinor - distributed;

    // Rank candidates by the fractional part they lost to the floor, expressed
    // exactly as an integer remainder so no float enters the comparison.
    const candidates = ratios
      .map((ratio, index) => ({
        index,
        ratio,
        loss: this.#amountMinor * ratio - (shares[index] ?? 0) * total,
      }))
      .filter((candidate) => candidate.ratio > 0)
      .sort((left, right) => right.loss - left.loss || left.index - right.index);

    for (const candidate of candidates) {
      if (remainder <= 0) {
        break;
      }
      shares[candidate.index] = (shares[candidate.index] ?? 0) + 1;
      remainder -= 1;
    }

    return Object.freeze(shares.map((share) => Money.of(share, this.#currency)));
  }

  /* --- Comparison -------------------------------------------------------- */

  public isZero(): boolean {
    return this.#amountMinor === 0;
  }

  public isNegative(): boolean {
    return this.#amountMinor < 0;
  }

  public isPositive(): boolean {
    return this.#amountMinor > 0;
  }

  public equals(other: Money): boolean {
    return this.#amountMinor === other.#amountMinor && this.#currency === other.#currency;
  }

  /** Negative when this is smaller, positive when larger, zero when equal. */
  public compare(other: Money): number {
    this.#assertSameCurrency(other);
    return this.#amountMinor - other.#amountMinor;
  }

  /* --- Presentation and serialisation ------------------------------------ */

  /**
   * Format for display. The locale is passed in rather than read from a global
   * so this stays a pure function of its inputs.
   */
  public format(locale: string): string {
    const exponent = this.exponent;
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency: this.#currency,
      minimumFractionDigits: exponent,
      maximumFractionDigits: exponent,
    }).format(this.#amountMinor / 10 ** exponent);
  }

  /** Plain decimal string with no currency symbol, for form inputs. */
  public toDecimalString(): string {
    const exponent = this.exponent;
    if (exponent === 0) {
      return String(this.#amountMinor);
    }
    const sign = this.#amountMinor < 0 ? '-' : '';
    const absolute = Math.abs(this.#amountMinor)
      .toString()
      .padStart(exponent + 1, '0');
    const whole = absolute.slice(0, absolute.length - exponent);
    const fraction = absolute.slice(absolute.length - exponent);
    return `${sign}${whole}.${fraction}`;
  }

  public toDto(): MoneyDto {
    return { amountMinor: this.#amountMinor, currency: this.#currency };
  }

  #assertSameCurrency(other: Money): void {
    if (this.#currency !== other.#currency) {
      throw new AppError(
        APP_ERROR_CODES.DOMAIN_CURRENCY_MISMATCH,
        'Amounts in different currencies cannot be combined.',
        { details: { left: this.#currency, right: other.#currency } },
      );
    }
  }
}
