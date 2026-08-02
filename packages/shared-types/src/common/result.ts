import type { AppErrorCode } from '../errors/error-codes';

/**
 * The wire-safe shape of a failure.
 *
 * Errors thrown inside the Electron main process cannot cross the IPC boundary
 * intact — the structured clone algorithm discards the prototype, the stack and
 * any custom fields. Every failure is therefore flattened into this shape
 * before it leaves the process that produced it.
 */
export interface SerializedError {
  /** Closed-union code the UI can branch on exhaustively. */
  readonly code: AppErrorCode;
  /** Operator-facing message. Never contains secrets or file system paths. */
  readonly message: string;
  /** Structured diagnostic payload (validation issues, driver codes, ...). */
  readonly details?: unknown;
}

export interface Success<TValue> {
  readonly ok: true;
  readonly value: TValue;
}

export interface Failure<TError> {
  readonly ok: false;
  readonly error: TError;
}

/**
 * Explicit success/failure union used at every trust boundary.
 *
 * Callers cannot read `value` without first narrowing on `ok`, which makes
 * "forgot to handle the error case" a compile error rather than a runtime one.
 */
export type Result<TValue, TError = SerializedError> = Success<TValue> | Failure<TError>;
