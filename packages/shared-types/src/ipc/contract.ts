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
 *
 * Note which services are deliberately absent: SqliteConnectionService,
 * MigrationService, SeedService and DatabaseBootstrapService have no channel,
 * no bridge group and no client. They run during startup and must never be
 * reachable from the renderer.
 *
 * Every response type is a plain DTO record. A domain class assigned here would
 * type-check structurally and then lose its prototype in the structured clone,
 * so domain objects use `#private` fields to make that a compile error.
 */
export interface IpcContract {
  'system:get-app-info': {
    /** `undefined` denotes a channel that takes no payload. */
    readonly request: undefined;
    readonly response: AppInfo;
  };

  /* --- Settings ---------------------------------------------------------- */

  'settings:get-snapshot': {
    readonly request: undefined;
    readonly response: SettingsSnapshotDto;
  };
  'settings:update-restaurant': {
    readonly request: UpdateRestaurantSettingsInput;
    readonly response: SettingsSnapshotDto;
  };

  /* --- Menu -------------------------------------------------------------- */

  'menu:get-menu': {
    readonly request: undefined;
    readonly response: MenuDto;
  };
  'menu:create-category': {
    readonly request: CreateCategoryInput;
    readonly response: MenuDto;
  };
  'menu:update-category': {
    readonly request: UpdateCategoryInput;
    readonly response: MenuDto;
  };
  'menu:delete-category': {
    readonly request: { readonly id: string };
    readonly response: MenuDto;
  };
  'menu:create-item': {
    readonly request: CreateMenuItemInput;
    readonly response: MenuDto;
  };
  'menu:update-item': {
    readonly request: UpdateMenuItemInput;
    readonly response: MenuDto;
  };
  'menu:delete-item': {
    readonly request: { readonly id: string };
    readonly response: MenuDto;
  };
  'menu:set-item-availability': {
    readonly request: SetItemAvailabilityInput;
    readonly response: MenuDto;
  };

  /* --- Database diagnostics ---------------------------------------------- */

  'database:get-status': {
    readonly request: undefined;
    readonly response: DatabaseStatusDto;
  };
  'database:run-deep-check': {
    readonly request: undefined;
    readonly response: DatabaseStatusDto;
  };
  'database:create-backup': {
    readonly request: undefined;
    readonly response: BackupDto;
  };
  'database:list-backups': {
    readonly request: undefined;
    readonly response: BackupListDto;
  };

  /* --- Tax and service-charge configuration ------------------------------- */

  'settings:create-tax-setting': {
    readonly request: CreateTaxSettingInput;
    readonly response: TaxSettingDto;
  };
  'settings:update-tax-setting': {
    readonly request: UpdateTaxSettingInput;
    readonly response: TaxSettingDto;
  };
  'settings:create-service-charge': {
    readonly request: CreateServiceChargeInput;
    readonly response: ServiceChargeSettingDto;
  };
  'settings:update-service-charge': {
    readonly request: UpdateServiceChargeInput;
    readonly response: ServiceChargeSettingDto;
  };

  /* --- Printer configuration ---------------------------------------------- */

  'printer:list': {
    readonly request: undefined;
    readonly response: readonly PrinterDto[];
  };
  'printer:create': {
    readonly request: CreatePrinterInput;
    readonly response: PrinterDto;
  };
  'printer:update': {
    readonly request: UpdatePrinterInput;
    readonly response: PrinterDto;
  };
  'printer:set-default': {
    readonly request: { readonly id: string };
    readonly response: PrinterDto;
  };

  /* --- Staff -------------------------------------------------------------- */

  // Note: there is no `user:soft-delete`. The approved UI plan specifies a
  // deactivate action and no delete, so the service method stays main-process
  // only. `user:activate` is the counterpart that keeps a deactivated account
  // recoverable — the whole point of listing inactive staff.
  'user:list': {
    readonly request: undefined;
    readonly response: readonly UserDto[];
  };
  'user:create': {
    readonly request: CreateUserInput;
    readonly response: UserDto;
  };
  'user:update': {
    readonly request: UpdateUserInput;
    readonly response: UserDto;
  };
  'user:activate': {
    readonly request: { readonly id: string };
    readonly response: UserDto;
  };
  'user:deactivate': {
    readonly request: { readonly id: string };
    readonly response: UserDto;
  };
  'user:reset-pin': {
    readonly request: ResetUserPinInput;
    readonly response: undefined;
  };

  'role:list': {
    readonly request: undefined;
    readonly response: readonly RoleDto[];
  };

  /* --- Operational preferences -------------------------------------------- */

  'system-settings:get-all': {
    readonly request: undefined;
    readonly response: SystemSettingsDto;
  };
  'system-settings:update': {
    readonly request: UpdateSystemSettingsInput;
    readonly response: SystemSettingsDto;
  };

  /* --- Media --------------------------------------------------------------- */

  // Images cross as base64 data URIs, never as filesystem paths. The renderer
  // produces one from a standard `<input type="file">` + `FileReader`, so no
  // native dialog — and no new Electron surface — is required.
  'media:save-image': {
    readonly request: SaveImageInput;
    readonly response: SavedImageDto;
  };
  'media:read-image': {
    readonly request: { readonly path: string };
    /** `null` when the stored file is gone or no longer readable as an image. */
    readonly response: string | null;
  };
}

export type IpcChannel = keyof IpcContract;

export type IpcRequest<TChannel extends IpcChannel> = IpcContract[TChannel]['request'];

export type IpcResponse<TChannel extends IpcChannel> = IpcContract[TChannel]['response'];
