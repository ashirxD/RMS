import type { IpcChannel } from './contract';

/**
 * Named constants for every channel in {@link IpcContract}.
 *
 * Production code must never type a channel string literal — always reference
 * `IPC_CHANNELS.*`. The `satisfies` clause guarantees these constants stay in
 * lock-step with the contract: delete or rename a contract key and this file
 * fails to compile.
 */
export const IPC_CHANNELS = {
  SYSTEM_GET_APP_INFO: 'system:get-app-info',
} as const satisfies Readonly<Record<string, IpcChannel>>;

export type IpcChannelName = (typeof IPC_CHANNELS)[keyof typeof IPC_CHANNELS];

/** Every channel the preload bridge is permitted to forward to the main process. */
export const ALLOWED_IPC_CHANNELS: readonly IpcChannel[] = Object.freeze(
  Object.values(IPC_CHANNELS),
);
