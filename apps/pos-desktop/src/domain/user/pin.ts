import { APP_ERROR_CODES } from '@rms/shared-types';
import { AppError } from '@rms/shared-utils';

/**
 * A staff PIN, format-validated only.
 *
 * Deliberately not a field on `User` — Sprint 2's domain model excludes
 * credential material entirely so a PIN can never ride along on an object
 * that later gets logged or mapped to a DTO. This value object exists purely
 * so "is this a well-formed PIN" is checked in one place before the plaintext
 * ever reaches `PinHasher`; nothing here touches hashing or storage.
 */
const PATTERN = /^[0-9]{4,6}$/;

export class Pin {
  #value: string;

  private constructor(value: string) {
    this.#value = value;
  }

  public static isValid(raw: string): boolean {
    return PATTERN.test(raw);
  }

  public static create(raw: string): Pin {
    if (!Pin.isValid(raw)) {
      throw new AppError(APP_ERROR_CODES.USER_INVALID, 'A PIN must be 4 to 6 digits.');
    }
    return new Pin(raw);
  }

  public get value(): string {
    return this.#value;
  }
}
