import { APP_ERROR_CODES } from '@rms/shared-types';
import { AppError } from '@rms/shared-utils';

/**
 * A thermal printer's paper width, in millimetres.
 *
 * A range, not a fixed enum of "58 or 80" — real hardware ships in more
 * widths than that (44/58/76/80/82/110/112mm across receipt, kitchen and
 * label printers), and hard-coding a short list risks rejecting a real
 * device the client has already bought.
 */
const MIN_MM = 20;
const MAX_MM = 300;

export class PaperWidth {
  #mm: number;

  private constructor(mm: number) {
    this.#mm = mm;
  }

  public static isValid(mm: number): boolean {
    return Number.isSafeInteger(mm) && mm >= MIN_MM && mm <= MAX_MM;
  }

  /** Throws `PRINTER_INVALID`. */
  public static create(mm: number): PaperWidth {
    if (!PaperWidth.isValid(mm)) {
      throw new AppError(
        APP_ERROR_CODES.PRINTER_INVALID,
        `Paper width must be between ${String(MIN_MM)}mm and ${String(MAX_MM)}mm.`,
      );
    }
    return new PaperWidth(mm);
  }

  public get mm(): number {
    return this.#mm;
  }
}
