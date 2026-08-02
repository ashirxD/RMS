/**
 * @rms/shared-types
 *
 * Type-only contracts shared by every application in the platform. This package
 * must stay free of runtime dependencies: the only values it exports are frozen
 * constant maps, so it can be imported safely into the sandboxed preload script
 * as well as the main process, the renderer and the backend.
 */

export type { Failure, Result, SerializedError, Success } from './common/result';

export { APP_ERROR_CODES } from './errors/error-codes';
export type { AppErrorCode } from './errors/error-codes';

export { RUNTIME_ENVIRONMENTS } from './system/app-info';
export type { AppInfo, RuntimeEnvironment, RuntimeVersions } from './system/app-info';

export { ALLOWED_IPC_CHANNELS, IPC_CHANNELS } from './ipc/channels';
export type { IpcChannelName } from './ipc/channels';
export type { IpcChannel, IpcContract, IpcRequest, IpcResponse } from './ipc/contract';
export type { IpcResult } from './ipc/envelope';
export { BRIDGE_NAMESPACE } from './ipc/bridge';
export type { RmsBridge, SystemBridge } from './ipc/bridge';
