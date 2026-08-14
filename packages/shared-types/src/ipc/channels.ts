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

  SETTINGS_GET_SNAPSHOT: 'settings:get-snapshot',
  SETTINGS_UPDATE_RESTAURANT: 'settings:update-restaurant',

  MENU_GET_MENU: 'menu:get-menu',
  MENU_CREATE_CATEGORY: 'menu:create-category',
  MENU_UPDATE_CATEGORY: 'menu:update-category',
  MENU_DELETE_CATEGORY: 'menu:delete-category',
  MENU_CREATE_ITEM: 'menu:create-item',
  MENU_UPDATE_ITEM: 'menu:update-item',
  MENU_DELETE_ITEM: 'menu:delete-item',
  MENU_SET_ITEM_AVAILABILITY: 'menu:set-item-availability',

  DATABASE_GET_STATUS: 'database:get-status',
  DATABASE_RUN_DEEP_CHECK: 'database:run-deep-check',
  DATABASE_CREATE_BACKUP: 'database:create-backup',
  DATABASE_LIST_BACKUPS: 'database:list-backups',

  SETTINGS_CREATE_TAX_SETTING: 'settings:create-tax-setting',
  SETTINGS_UPDATE_TAX_SETTING: 'settings:update-tax-setting',
  SETTINGS_CREATE_SERVICE_CHARGE: 'settings:create-service-charge',
  SETTINGS_UPDATE_SERVICE_CHARGE: 'settings:update-service-charge',

  PRINTER_LIST: 'printer:list',
  PRINTER_CREATE: 'printer:create',
  PRINTER_UPDATE: 'printer:update',
  PRINTER_SET_DEFAULT: 'printer:set-default',

  USER_LIST: 'user:list',
  USER_CREATE: 'user:create',
  USER_UPDATE: 'user:update',
  USER_ACTIVATE: 'user:activate',
  USER_DEACTIVATE: 'user:deactivate',
  USER_RESET_PIN: 'user:reset-pin',

  ROLE_LIST: 'role:list',

  SYSTEM_SETTINGS_GET_ALL: 'system-settings:get-all',
  SYSTEM_SETTINGS_UPDATE: 'system-settings:update',

  MEDIA_SAVE_IMAGE: 'media:save-image',
  MEDIA_READ_IMAGE: 'media:read-image',
} as const satisfies Readonly<Record<string, IpcChannel>>;

export type IpcChannelName = (typeof IPC_CHANNELS)[keyof typeof IPC_CHANNELS];

/** Every channel the preload bridge is permitted to forward to the main process. */
export const ALLOWED_IPC_CHANNELS: readonly IpcChannel[] = Object.freeze(
  Object.values(IPC_CHANNELS),
);
