import type { AppInfo } from '../system/app-info';
import type { IpcResult } from './envelope';

/**
 * Property name under which the preload script exposes the bridge on `window`.
 *
 * Declared here so the preload script and the renderer agree without either one
 * hard-coding the literal.
 */
export const BRIDGE_NAMESPACE = 'rms';

export interface SystemBridge {
  getAppInfo(): Promise<IpcResult<AppInfo>>;
}

/**
 * The complete surface exposed to the renderer through `contextBridge`.
 *
 * Deliberately a set of *named, narrow* methods rather than a generic
 * `invoke(channel, payload)` pipe: a generic pipe would let any script running
 * in the renderer (including one injected via a compromised dependency) reach
 * every channel the main process registers. Enumerating methods keeps the
 * blast radius equal to exactly what the UI needs.
 *
 * Grouped by domain so it mirrors `src/services/`.
 */
export interface RmsBridge {
  readonly system: SystemBridge;
}
