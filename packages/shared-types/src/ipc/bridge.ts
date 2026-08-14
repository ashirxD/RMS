import type { BackupDto, BackupListDto, DatabaseStatusDto } from '../database/database';
import type { SavedImageDto, SaveImageInput } from '../media/media';
import type {
  CreateCategoryInput,
  CreateMenuItemInput,
  MenuDto,
  SetItemAvailabilityInput,
  UpdateCategoryInput,
  UpdateMenuItemInput,
} from '../menu/menu';
import type { CreatePrinterInput, PrinterDto, UpdatePrinterInput } from '../printer/printer';
import type {
  CreateServiceChargeInput,
  CreateTaxSettingInput,
  ServiceChargeSettingDto,
  SettingsSnapshotDto,
  TaxSettingDto,
  UpdateRestaurantSettingsInput,
  UpdateServiceChargeInput,
  UpdateTaxSettingInput,
} from '../settings/settings';
import type {
  SystemSettingsDto,
  UpdateSystemSettingsInput,
} from '../system-settings/system-settings';
import type { AppInfo } from '../system/app-info';
import type {
  CreateUserInput,
  ResetUserPinInput,
  RoleDto,
  UpdateUserInput,
  UserDto,
} from '../user/user';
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
  createTaxSetting(input: CreateTaxSettingInput): Promise<IpcResult<TaxSettingDto>>;
  updateTaxSetting(input: UpdateTaxSettingInput): Promise<IpcResult<TaxSettingDto>>;
  createServiceCharge(input: CreateServiceChargeInput): Promise<IpcResult<ServiceChargeSettingDto>>;
  updateServiceCharge(input: UpdateServiceChargeInput): Promise<IpcResult<ServiceChargeSettingDto>>;
}

export interface PrinterBridge {
  list(): Promise<IpcResult<readonly PrinterDto[]>>;
  create(input: CreatePrinterInput): Promise<IpcResult<PrinterDto>>;
  update(input: UpdatePrinterInput): Promise<IpcResult<PrinterDto>>;
  setDefault(input: { readonly id: string }): Promise<IpcResult<PrinterDto>>;
}

/**
 * Staff management. No `softDelete`: the approved UI plan specifies a
 * deactivate action and no delete, so that service method is not reachable
 * from the renderer at all.
 */
export interface UserBridge {
  /** Active *and* deactivated staff. Soft-deleted accounts are never returned. */
  list(): Promise<IpcResult<readonly UserDto[]>>;
  create(input: CreateUserInput): Promise<IpcResult<UserDto>>;
  update(input: UpdateUserInput): Promise<IpcResult<UserDto>>;
  activate(input: { readonly id: string }): Promise<IpcResult<UserDto>>;
  deactivate(input: { readonly id: string }): Promise<IpcResult<UserDto>>;
  /** Returns nothing: a PIN, hashed or not, must never travel back to the UI. */
  resetPin(input: ResetUserPinInput): Promise<IpcResult<undefined>>;
}

/** Read-only this sprint: the UI needs a role dropdown, not a role editor. */
export interface RoleBridge {
  list(): Promise<IpcResult<readonly RoleDto[]>>;
}

export interface SystemSettingsBridge {
  getAll(): Promise<IpcResult<SystemSettingsDto>>;
  update(input: UpdateSystemSettingsInput): Promise<IpcResult<SystemSettingsDto>>;
}

/**
 * Images cross as base64 data URIs in both directions — never a filesystem
 * path the renderer could act on, and never a Buffer.
 */
export interface MediaBridge {
  saveImage(input: SaveImageInput): Promise<IpcResult<SavedImageDto>>;
  /** `null` when the stored file is missing or no longer a readable image. */
  readImage(input: { readonly path: string }): Promise<IpcResult<string | null>>;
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
  readonly printer: PrinterBridge;
  readonly user: UserBridge;
  readonly role: RoleBridge;
  readonly systemSettings: SystemSettingsBridge;
  readonly media: MediaBridge;
}
