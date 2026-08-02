import type { AppInfo } from '../system/app-info';

/**
 * The single source of truth for every message that may cross the Electron
 * process boundary.
 *
 * Adding a feature means adding one entry here. Both sides of the bridge derive
 * their types from this map, so a request/response mismatch is a compile error
 * in the main process, the preload script and the renderer simultaneously.
 *
 * Channel naming: `<domain>:<verb-noun>`, kebab-cased. Domains map 1:1 onto
 * folders in `src/services/`.
 */
export interface IpcContract {
  'system:get-app-info': {
    /** `undefined` denotes a channel that takes no payload. */
    readonly request: undefined;
    readonly response: AppInfo;
  };
}

export type IpcChannel = keyof IpcContract;

export type IpcRequest<TChannel extends IpcChannel> = IpcContract[TChannel]['request'];

export type IpcResponse<TChannel extends IpcChannel> = IpcContract[TChannel]['response'];
