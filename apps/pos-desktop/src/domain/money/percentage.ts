import { APP_ERROR_CODES, RATE_SCALE_PPM } from '@rms/shared-types';
import { AppError } from '@rms/shared-utils';

/**
 * A rate expressed in parts per million, `0` to `1_000_000` (0% to 100%).
 *
 * `TaxSetting` and `ServiceChargeSetting` both stored this exact bounds check
 * and the exact same ppm-to-percent conversion independently. Consolidated
 * here, but each keeps throwing its own already-shipped error code via
 * `isValidPpm` — a refactor must not change what error a caller already
 * receives for a rule that already existed.
 */
export class Percentage {
  public static readonly MIN_PPM = 0;
  public static readonly MAX_PPM = RATE_SCALE_PPM;

  #ppm: number;

  private constructor(ppm: number) {
    this.#ppm = ppm;
  }

  public static isValidPpm(ppm: number): boolean {
    return Number.isSafeInteger(ppm) && ppm >= Percentage.MIN_PPM && ppm <= Percentage.MAX_PPM;
  }

  /** Throws `DOMAIN_INVARIANT_VIOLATED`. Callers with an established error code should use `isValidPpm` instead. */
  public static ofPpm(ppm: number): Percentage {
    if (!Percentage.isValidPpm(ppm)) {
      throw new AppError(
        APP_ERROR_CODES.DOMAIN_INVARIANT_VIOLATED,
        'A percentage must be between 0% and 100%.',
      );
    }
    return new Percentage(ppm);
  }

  /** Human-readable percentage, e.g. `8.875` for `88_750` ppm. Pure — no instance required. */
  public static toPercent(ppm: number): number {
    return ppm / (Percentage.MAX_PPM / 100);
  }

  public get ppm(): number {
    return this.#ppm;
  }

  public get percent(): number {
    return Percentage.toPercent(this.#ppm);
  }
}
