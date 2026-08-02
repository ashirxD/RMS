import type { Result } from '../common/result';

/**
 * Every IPC handler resolves with this envelope — it never rejects.
 *
 * `ipcRenderer.invoke` rejects with a string-mangled `Error` that has lost its
 * type, code and cause, so rejection is unusable as an error channel. Handlers
 * therefore catch everything and resolve with a `Failure` instead.
 */
export type IpcResult<TValue> = Result<TValue>;
