/**
 * @rms/shared-utils
 *
 * Pure helpers with no I/O and no framework coupling, safe to import from the
 * Electron main process, the renderer and the backend alike.
 */

export { err, isErr, isOk, mapResult, ok, unwrapOr } from './result/result';
export type { SerializedResult } from './result/result';

export { AppError, isAppError, toSerializedError } from './errors/app-error';

export { createId, isValidId } from './id/id';

export { formatLocal, nowIso, systemClock, toIso } from './time/clock';
export type { Clock } from './time/clock';
