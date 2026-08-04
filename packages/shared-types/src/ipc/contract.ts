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
}

export type IpcChannel = keyof IpcContract;

export type IpcRequest<TChannel extends IpcChannel> = IpcContract[TChannel]['request'];

export type IpcResponse<TChannel extends IpcChannel> = IpcContract[TChannel]['response'];
