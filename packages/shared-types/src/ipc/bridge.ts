import type { BackupDto, BackupListDto, DatabaseStatusDto } from '../database/database';
import type {
  CreateCategoryInput,
  CreateMenuItemInput,
  MenuDto,
  SetItemAvailabilityInput,
  UpdateCategoryInput,
  UpdateMenuItemInput,
} from '../menu/menu';
import type { SettingsSnapshotDto, UpdateRestaurantSettingsInput } from '../settings/settings';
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

export interface SettingsBridge {
  getSnapshot(): Promise<IpcResult<SettingsSnapshotDto>>;
  updateRestaurant(input: UpdateRestaurantSettingsInput): Promise<IpcResult<SettingsSnapshotDto>>;
}

export interface MenuBridge {
  getMenu(): Promise<IpcResult<MenuDto>>;
  createCategory(input: CreateCategoryInput): Promise<IpcResult<MenuDto>>;
  updateCategory(input: UpdateCategoryInput): Promise<IpcResult<MenuDto>>;
  deleteCategory(input: { readonly id: string }): Promise<IpcResult<MenuDto>>;
  createItem(input: CreateMenuItemInput): Promise<IpcResult<MenuDto>>;
  updateItem(input: UpdateMenuItemInput): Promise<IpcResult<MenuDto>>;
  deleteItem(input: { readonly id: string }): Promise<IpcResult<MenuDto>>;
  setItemAvailability(input: SetItemAvailabilityInput): Promise<IpcResult<MenuDto>>;
}

export interface DatabaseBridge {
  getStatus(): Promise<IpcResult<DatabaseStatusDto>>;
  runDeepCheck(): Promise<IpcResult<DatabaseStatusDto>>;
  createBackup(): Promise<IpcResult<BackupDto>>;
  listBackups(): Promise<IpcResult<BackupListDto>>;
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
 * Grouped by domain so it mirrors `src/services/`. Note there is no `migration`
 * or `seed` group: those run at startup and are not renderer-reachable.
 */
export interface RmsBridge {
  readonly system: SystemBridge;
  readonly settings: SettingsBridge;
  readonly menu: MenuBridge;
  readonly database: DatabaseBridge;
}
