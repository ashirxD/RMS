import { APP_ERROR_CODES } from '@rms/shared-types';
import { AppError } from '@rms/shared-utils';

/**
 * A phone or WhatsApp number, validated permissively.
 *
 * This installation's settings support 30 currencies across as many
 * jurisdictions (`CURRENCY_EXPONENTS`), so a country-specific format (e.g.
 * requiring `+92` for Pakistan) would reject every other country's numbers.
 * The rule is deliberately loose: digits, spaces, dashes, parentheses and an
 * optional leading `+`, 7 to 20 characters — wide enough to admit any real
 * international number, narrow enough to catch obvious garbage.
 */
const PATTERN = /^\+?[0-9()\-\s]{7,20}$/;

export class PhoneNumber {
  #value: string;

  private constructor(value: string) {
    this.#value = value;
  }

  public static isValid(raw: string): boolean {
    return PATTERN.test(raw.trim());
  }

  /** Throws `DOMAIN_INVARIANT_VIOLATED`. Callers with an established error code should use `isValid` instead. */
  public static create(raw: string): PhoneNumber {
    const trimmed = raw.trim();
    if (!PhoneNumber.isValid(trimmed)) {
      throw new AppError(
        APP_ERROR_CODES.DOMAIN_INVARIANT_VIOLATED,
        'That phone number is not valid.',
      );
    }
    return new PhoneNumber(trimmed);
  }

  public get value(): string {
    return this.#value;
  }
}
