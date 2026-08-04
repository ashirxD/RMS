import { APP_ERROR_CODES } from '@rms/shared-types';
import { AppError } from '@rms/shared-utils';

/**
 * Rounding modes, defined against negative inputs using Java BigDecimal
 * semantics. The sign behaviour matters: a caller who picks `DOWN` to be
 * conservative on a refund must not get a larger-magnitude number.
 */
export const ROUNDING_MODES = {
  /** Toward zero. -2.5 -> -2, 2.5 -> 2. */
  DOWN: 'DOWN',
  /** Away from zero. -2.1 -> -3, 2.1 -> 3. */
  UP: 'UP',
  /** Toward negative infinity. -2.1 -> -3, 2.1 -> 2. */
  FLOOR: 'FLOOR',
  /** Toward positive infinity. -2.1 -> -2, 2.1 -> 3. */
  CEILING: 'CEILING',
  /** Nearest; ties away from zero. -2.5 -> -3, 2.5 -> 3. The retail default. */
  HALF_UP: 'HALF_UP',
  /** Nearest; ties to the even neighbour. Reduces bias over many roundings. */
  HALF_EVEN: 'HALF_EVEN',
} as const;

export type RoundingMode = (typeof ROUNDING_MODES)[keyof typeof ROUNDING_MODES];

function assertSafeInteger(value: number, what: string): void {
  if (!Number.isSafeInteger(value)) {
    throw new AppError(
      APP_ERROR_CODES.DOMAIN_ARITHMETIC_OVERFLOW,
      'A monetary calculation exceeded the range that can be represented exactly.',
      { details: { what } },
    );
  }
}

/**
 * The single exact arithmetic primitive: `round(value * numerator / denominator)`.
 *
 * Every money operation in the system is expressed on top of this — percentage
 * of, inclusive-tax extraction, quantity scaling, proportional allocation — so
 * there is exactly one place where rounding happens, one overflow guard, and
 * one set of tests.
 *
 * Implemented with integer arithmetic throughout. The intermediate product is
 * checked against `Number.MAX_SAFE_INTEGER` rather than allowed to degrade
 * silently: past 2^53, `2^53 + 1 === 2^53` evaluates true and a wrong total is
 * produced with no error at all.
 */
export function mulDiv(
  value: number,
  numerator: number,
  denominator: number,
  mode: RoundingMode,
): number {
  assertSafeInteger(value, 'value');
  assertSafeInteger(numerator, 'numerator');
  assertSafeInteger(denominator, 'denominator');

  if (denominator === 0) {
    throw new AppError(
      APP_ERROR_CODES.DOMAIN_INVARIANT_VIOLATED,
      'A monetary calculation attempted to divide by zero.',
    );
  }

  const product = value * numerator;
  assertSafeInteger(product, 'product');

  // Truncated division, then normalised. Float division of two safe integers
  // can land a hair either side of an integer boundary, so the quotient is
  // corrected using the exact remainder rather than trusted directly.
  let quotient = Math.trunc(product / denominator);
  let remainder = product - quotient * denominator;

  if (Math.abs(remainder) >= Math.abs(denominator)) {
    const correction = Math.trunc(remainder / denominator);
    quotient += correction;
    remainder -= correction * denominator;
  }

  if (remainder === 0) {
    return quotient;
  }

  const isNegative = product < 0 !== denominator < 0;
  const step = isNegative ? -1 : 1;
  const twiceRemainder = Math.abs(remainder) * 2;
  const absDenominator = Math.abs(denominator);

  switch (mode) {
    case ROUNDING_MODES.DOWN:
      return quotient;
    case ROUNDING_MODES.UP:
      return quotient + step;
    case ROUNDING_MODES.FLOOR:
      return isNegative ? quotient - 1 : quotient;
    case ROUNDING_MODES.CEILING:
      return isNegative ? quotient : quotient + 1;
    case ROUNDING_MODES.HALF_UP:
      return twiceRemainder >= absDenominator ? quotient + step : quotient;
    case ROUNDING_MODES.HALF_EVEN: {
      if (twiceRemainder > absDenominator) {
        return quotient + step;
      }
      if (twiceRemainder < absDenominator) {
        return quotient;
      }
      return quotient % 2 === 0 ? quotient : quotient + step;
    }
  }
}
