import { CURRENCY_EXPONENTS, RATE_SCALE_PPM, type CurrencyCode } from '@rms/shared-types';

/**
 * Presentation helpers shared by more than one renderer module.
 *
 * Every function here is pure and total: it takes what it needs as arguments,
 * reads no global, performs no I/O, and returns a value for every input rather
 * than throwing. Parsers return `null` for "not a valid entry" so a form can
 * show feedback instead of handling an exception on every keystroke.
 *
 * These are *presentation* helpers, not business rules. `Money`,
 * `TaxSetting` and the rest of `src/domain` remain the authority on what an
 * amount or a rate means; this file only turns those values into strings an
 * operator can read, and operator-typed strings back into the integers the
 * domain expects.
 */

/**
 * Parse an operator-typed amount into integer minor units.
 *
 * Deliberately string-based. `Math.round(parseFloat(x) * 100)` is the exact
 * float round-trip ADR 0005 bans, and it is wrong for 3-decimal currencies.
 * Splitting on the decimal point and padding keeps the whole path integral.
 *
 * Returns `null` for anything that is not a plain non-negative decimal, for
 * more decimal places than the currency has, and for a value too large to be a
 * safe integer. An empty string is therefore `null` too — a blank field is not
 * zero, and treating it as zero is how a free item reaches a receipt.
 *
 * Moved here verbatim from `MenuManagementPage`, with the currency replacing
 * the exponent as the argument so no caller has to derive one first.
 */
export function parsePriceToMinor(input: string, currency: CurrencyCode): number | null {
  const exponent = CURRENCY_EXPONENTS[currency];
  const trimmed = input.trim();
  if (!/^\d+(\.\d+)?$/.test(trimmed)) {
    return null;
  }
  const [whole = '0', fraction = ''] = trimmed.split('.');
  if (fraction.length > exponent) {
    return null;
  }
  const padded = fraction.padEnd(exponent, '0');
  const combined = `${whole}${padded}`;
  const value = Number(combined);
  return Number.isSafeInteger(value) ? value : null;
}

/**
 * Number of decimal places an operator may type for this currency.
 *
 * Exposed so a form can say "at most 2 decimal places" without importing the
 * currency table itself.
 */
export function decimalPlacesFor(currency: CurrencyCode): number {
  return CURRENCY_EXPONENTS[currency];
}

/**
 * The most decimal places a percentage can carry without losing precision.
 *
 * Rates are stored in parts per million, so 0.0001% is exactly 1 ppm and
 * anything finer cannot be represented.
 */
export const PERCENT_DECIMAL_PLACES = 4;

/** Parts per million in one percent. 1% = 10_000 ppm, so 1 ppm = 0.0001%. */
const PPM_PER_PERCENT = RATE_SCALE_PPM / 100;

/**
 * A parts-per-million rate as a bare percentage string: 88_750 becomes
 * `"8.875"`, 200_000 becomes `"20"`, 0 becomes `"0"`.
 *
 * No `%` suffix, because this is what prefills a {@link PercentageInput} — the
 * exact inverse of {@link parsePercentToPpm}, and `parsePercentToPpm` would
 * reject a value with a symbol in it. `formatRatePpm` adds the symbol for
 * display.
 *
 * Integer arithmetic throughout, so the round trip
 * `parsePercentToPpm(ratePpmToPercentString(n)) === n` holds for every rate the
 * domain permits. Dividing and re-parsing through a float does not: it is the
 * same reasoning that keeps money in minor units, and a rate that drifts by one
 * ppm on a save/reload cycle puts the wrong tax on every subsequent receipt.
 *
 * Trailing zeros are stripped, so a whole percentage reads "20" rather than
 * "20.0000".
 */
export function ratePpmToPercentString(ratePpm: number): string {
  const sign = ratePpm < 0 ? '-' : '';
  const absolute = Math.abs(ratePpm);
  const whole = Math.trunc(absolute / PPM_PER_PERCENT);
  const fraction = String(absolute % PPM_PER_PERCENT)
    .padStart(PERCENT_DECIMAL_PLACES, '0')
    .replace(/0+$/, '');
  return fraction === '' ? `${sign}${String(whole)}` : `${sign}${String(whole)}.${fraction}`;
}

/**
 * Format a parts-per-million rate as a percentage for display. 88_750 ppm
 * renders as "8.875%".
 *
 * Delegates to {@link ratePpmToPercentString} so display and input share one
 * conversion. The previous implementation divided into a float and called
 * `toFixed(3)`, which silently floored anything finer than 0.001% — a 1 ppm
 * rate rendered as "0%". Every rate in the seed data formats identically either
 * way; only sub-0.001% rates change, from wrong to right.
 */
export function formatRatePpm(ratePpm: number): string {
  return `${ratePpmToPercentString(ratePpm)}%`;
}

/**
 * Parse an operator-typed percentage into parts per million. "8.875" becomes
 * 88_750.
 *
 * Integral for the same reason {@link parsePriceToMinor} is: a rate that is
 * one ppm off after a float round-trip puts the wrong tax on every line of
 * every receipt. Returns `null` for a non-decimal entry, for more than
 * {@link PERCENT_DECIMAL_PLACES} decimals, and for anything above 100% — the
 * structural ceiling the domain and the IPC boundary both already enforce.
 */
export function parsePercentToPpm(input: string): number | null {
  const trimmed = input.trim();
  if (!/^\d+(\.\d+)?$/.test(trimmed)) {
    return null;
  }
  const [whole = '0', fraction = ''] = trimmed.split('.');
  if (fraction.length > PERCENT_DECIMAL_PLACES) {
    return null;
  }
  const padded = fraction.padEnd(PERCENT_DECIMAL_PLACES, '0');
  const value = Number(`${whole}${padded}`);
  if (!Number.isSafeInteger(value) || value > RATE_SCALE_PPM) {
    return null;
  }
  return value;
}

const BYTE_UNITS: readonly string[] = ['KB', 'MB', 'GB', 'TB'];

/**
 * Format a byte count for a diagnostics screen.
 *
 * `null` is "unknown" rather than zero: a database size the health check could
 * not read must not be reported as an empty database.
 *
 * Moved here verbatim from `DatabaseStatusPage`.
 */
export function formatBytes(bytes: number | null): string {
  if (bytes === null) {
    return 'unknown';
  }
  if (bytes < 1024) {
    return `${String(bytes)} B`;
  }
  let value = bytes / 1024;
  let unitIndex = 0;
  while (value >= 1024 && unitIndex < BYTE_UNITS.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }
  return `${value.toFixed(1)} ${BYTE_UNITS[unitIndex] ?? 'KB'}`;
}
