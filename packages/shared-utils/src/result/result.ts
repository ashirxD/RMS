import type { Failure, Result, Success } from '@rms/shared-types';

/** Wrap a value as a successful {@link Result}. */
export function ok<TValue>(value: TValue): Success<TValue> {
  return { ok: true, value };
}

/** Wrap an error as a failed {@link Result}. */
export function err<TError>(error: TError): Failure<TError> {
  return { ok: false, error };
}

/** Type guard narrowing a {@link Result} to its success branch. */
export function isOk<TValue, TError>(result: Result<TValue, TError>): result is Success<TValue> {
  return result.ok;
}

/** Type guard narrowing a {@link Result} to its failure branch. */
export function isErr<TValue, TError>(result: Result<TValue, TError>): result is Failure<TError> {
  return !result.ok;
}

/**
 * Extract the value, or fall back when the result failed.
 *
 * Preferred over `unwrap()`-style helpers that throw: at a UI boundary a
 * fallback is almost always the correct behaviour, and it keeps the call site
 * total.
 */
export function unwrapOr<TValue, TError>(result: Result<TValue, TError>, fallback: TValue): TValue {
  return result.ok ? result.value : fallback;
}

/** Apply a transformation to the success branch, leaving failures untouched. */
export function mapResult<TValue, TNext, TError>(
  result: Result<TValue, TError>,
  transform: (value: TValue) => TNext,
): Result<TNext, TError> {
  return result.ok ? ok(transform(result.value)) : result;
}

/** Convenience alias for the ubiquitous `Result<T, SerializedError>`. */
export type SerializedResult<TValue> = Result<TValue>;
