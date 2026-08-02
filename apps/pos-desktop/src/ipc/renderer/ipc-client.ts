import { APP_ERROR_CODES, type IpcResult, type RmsBridge } from '@rms/shared-types';
import { AppError } from '@rms/shared-utils';

/**
 * Resolve the preload bridge, or fail with a typed error.
 *
 * The bridge is absent only when something is structurally wrong — preload
 * failed to load, or the window was created without it. Surfacing that as a
 * recognisable `AppError` rather than a `TypeError` on `undefined` means the UI
 * can show "the application is not installed correctly" instead of a blank
 * screen.
 */
export function getBridge(): RmsBridge {
  const bridge = window.rms;

  if (bridge === undefined) {
    throw new AppError(
      APP_ERROR_CODES.IPC_BRIDGE_UNAVAILABLE,
      'The application bridge is unavailable. Restart the application; if the problem persists, reinstall it.',
    );
  }

  return bridge;
}

/**
 * Collapse an {@link IpcResult} into its value, throwing an {@link AppError} on
 * failure.
 *
 * The `Result` envelope exists so that failures survive the process boundary
 * intact. Once safely inside the renderer, exceptions are the more ergonomic
 * shape: a React error boundary or a `try/catch` in a hook can handle them in
 * one place instead of every call site re-checking `ok`.
 *
 * The error code is preserved, so callers that need to branch on a specific
 * failure still can.
 */
export function unwrapIpcResult<TValue>(result: IpcResult<TValue>): TValue {
  if (result.ok) {
    return result.value;
  }

  throw new AppError(result.error.code, result.error.message, { details: result.error.details });
}
