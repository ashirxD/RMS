import { APP_ERROR_CODES, type AppErrorCode, type SerializedError } from '@rms/shared-types';

/**
 * The only error type application code should throw.
 *
 * Carrying a closed-union `code` means every layer above can react to a failure
 * without string-matching on messages — messages are for humans and are free to
 * change, codes are part of the contract.
 */
export class AppError extends Error {
  public readonly code: AppErrorCode;
  public readonly details: unknown;

  public constructor(
    code: AppErrorCode,
    message: string,
    options?: { details?: unknown; cause?: unknown },
  ) {
    super(message, options?.cause === undefined ? undefined : { cause: options.cause });
    this.name = 'AppError';
    this.code = code;
    this.details = options?.details;
  }

  public toSerialized(): SerializedError {
    return this.details === undefined
      ? { code: this.code, message: this.message }
      : { code: this.code, message: this.message, details: this.details };
  }
}

export function isAppError(value: unknown): value is AppError {
  return value instanceof AppError;
}

/**
 * Flatten any thrown value into a wire-safe {@link SerializedError}.
 *
 * Unknown throwables are deliberately reduced to a generic message: raw
 * exception text can leak absolute file paths, SQL fragments or connection
 * strings, none of which belong in a renderer that ships to customer sites.
 */
export function toSerializedError(
  value: unknown,
  fallbackCode: AppErrorCode = APP_ERROR_CODES.UNKNOWN,
): SerializedError {
  if (isAppError(value)) {
    return value.toSerialized();
  }

  return {
    code: fallbackCode,
    message: 'An unexpected error occurred. Please retry, then contact support if it persists.',
  };
}
