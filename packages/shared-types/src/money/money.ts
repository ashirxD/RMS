/**
 * ISO 4217 minor-unit exponents for the currencies the product supports.
 *
 * This is the SINGLE source of truth for how many minor units a currency has.
 * The exponent is deliberately NOT carried on a `MoneyDto` and NOT stored per
 * row: an amount and an exponent that can disagree is a 10x error waiting to
 * happen, and `restaurant_settings` storing its own exponent would let an owner
 * silently rescale every price already written under the old value.
 *
 * A currency absent from this table is rejected at startup with a clear
 * message, which is a far better failure than guessing 2.
 */
export const CURRENCY_EXPONENTS = {
  AED: 2,
  AUD: 2,
  BHD: 3,
  CAD: 2,
  CHF: 2,
  CNY: 2,
  EUR: 2,
  GBP: 2,
  HKD: 2,
  IDR: 2,
  INR: 2,
  JOD: 3,
  JPY: 0,
  KRW: 0,
  KWD: 3,
  LKR: 2,
  MYR: 2,
  NGN: 2,
  NZD: 2,
  OMR: 3,
  PKR: 2,
  QAR: 2,
  SAR: 2,
  SGD: 2,
  THB: 2,
  TND: 3,
  TRY: 2,
  USD: 2,
  VND: 0,
  ZAR: 2,
} as const satisfies Readonly<Record<string, 0 | 2 | 3>>;

export type CurrencyCode = keyof typeof CURRENCY_EXPONENTS;

/**
 * Typed as a non-empty tuple so `z.enum()` infers the {@link CurrencyCode}
 * union rather than widening to `string`. `Object.keys` of a non-empty `as
 * const` object is exactly that, which the compiler cannot prove on its own.
 */
export const SUPPORTED_CURRENCY_CODES = Object.freeze(
  Object.keys(CURRENCY_EXPONENTS) as [CurrencyCode, ...CurrencyCode[]],
);

export function isSupportedCurrency(value: string): value is CurrencyCode {
  return Object.prototype.hasOwnProperty.call(CURRENCY_EXPONENTS, value);
}

/**
 * Wire representation of a monetary amount.
 *
 * Deliberately a plain record with no methods: class instances do not survive
 * Electron's structured clone (the prototype is dropped silently, without an
 * error). The behaviour-bearing `Money` value object lives in the app's domain
 * layer and converts to and from this shape at the IPC boundary.
 *
 * `amountMinor` is an integer count of the currency's minor unit — 1234 GBP
 * minor units is £12.34. Never a float.
 */
export interface MoneyDto {
  readonly amountMinor: number;
  readonly currency: CurrencyCode;
}

/**
 * Scale used for every rate in the system: parts per million.
 *
 * 1_000_000 ppm = 100%. 8.875% (New York City) = 88_750 ppm.
 *
 * Basis points were the original choice and are wrong: they can only express
 * whole multiples of 0.01%, so NYC's 8.875% and California's 0.125% district
 * increments are unrepresentable. Rounding 8.875% to 8.87% or 8.88% is a
 * standing error against every filed sales-tax return.
 */
export const RATE_SCALE_PPM = 1_000_000;
