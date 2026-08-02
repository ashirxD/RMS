import { ipcRenderer } from 'electron';

import {
  IPC_CHANNELS,
  type IpcChannel,
  type IpcRequest,
  type IpcResponse,
  type IpcResult,
  type RmsBridge,
} from '@rms/shared-types';

/**
 * Argument list for a channel, derived from its contract entry.
 *
 * Channels declaring `request: undefined` take no argument at all; every other
 * channel requires exactly one. Modelling it as a tuple rather than an optional
 * parameter means "forgot to pass the payload" is a compile error instead of a
 * validation failure discovered at run time.
 */
type InvokeArgs<TChannel extends IpcChannel> =
  IpcRequest<TChannel> extends undefined ? [] : [payload: IpcRequest<TChannel>];

/**
 * Typed wrapper over `ipcRenderer.invoke`.
 *
 * Private to this module: the renderer never receives it. Exposing a generic
 * `invoke(channel, payload)` across the context bridge would let any script in
 * the renderer — including one arriving through a compromised npm dependency —
 * reach every channel the main process registers. The bridge below therefore
 * publishes named methods only.
 */
async function invoke<TChannel extends IpcChannel>(
  channel: TChannel,
  ...args: InvokeArgs<TChannel>
): Promise<IpcResult<IpcResponse<TChannel>>> {
  return (await ipcRenderer.invoke(channel, ...args)) as IpcResult<IpcResponse<TChannel>>;
}

/**
 * The object published to the renderer as `window.rms`.
 *
 * Frozen at every level. `contextBridge` already copies values across the
 * isolation boundary, so mutation could not leak back into the preload realm —
 * freezing is defence in depth against renderer code monkey-patching the API
 * other renderer code relies on.
 */
export function createBridge(): RmsBridge {
  return Object.freeze({
    system: Object.freeze({
      getAppInfo: () => invoke(IPC_CHANNELS.SYSTEM_GET_APP_INFO),
    }),
  });
}
