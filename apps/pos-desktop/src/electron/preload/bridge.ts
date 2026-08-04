import { ipcRenderer } from 'electron';

import {
  IPC_CHANNELS,
  type CreateCategoryInput,
  type CreateMenuItemInput,
  type IpcChannel,
  type IpcRequest,
  type IpcResponse,
  type IpcResult,
  type RmsBridge,
  type SetItemAvailabilityInput,
  type UpdateCategoryInput,
  type UpdateMenuItemInput,
  type UpdateRestaurantSettingsInput,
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
 *
 * Every method here permanently widens the attack surface, so the set is
 * exactly what the three Sprint 2 screens need and nothing more. Migrations,
 * seeding, connection management and restore are absent by design.
 */
export function createBridge(): RmsBridge {
  return Object.freeze({
    system: Object.freeze({
      getAppInfo: () => invoke(IPC_CHANNELS.SYSTEM_GET_APP_INFO),
    }),

    settings: Object.freeze({
      getSnapshot: () => invoke(IPC_CHANNELS.SETTINGS_GET_SNAPSHOT),
      updateRestaurant: (input: UpdateRestaurantSettingsInput) =>
        invoke(IPC_CHANNELS.SETTINGS_UPDATE_RESTAURANT, input),
    }),

    menu: Object.freeze({
      getMenu: () => invoke(IPC_CHANNELS.MENU_GET_MENU),
      createCategory: (input: CreateCategoryInput) =>
        invoke(IPC_CHANNELS.MENU_CREATE_CATEGORY, input),
      updateCategory: (input: UpdateCategoryInput) =>
        invoke(IPC_CHANNELS.MENU_UPDATE_CATEGORY, input),
      deleteCategory: (input: { readonly id: string }) =>
        invoke(IPC_CHANNELS.MENU_DELETE_CATEGORY, input),
      createItem: (input: CreateMenuItemInput) => invoke(IPC_CHANNELS.MENU_CREATE_ITEM, input),
      updateItem: (input: UpdateMenuItemInput) => invoke(IPC_CHANNELS.MENU_UPDATE_ITEM, input),
      deleteItem: (input: { readonly id: string }) => invoke(IPC_CHANNELS.MENU_DELETE_ITEM, input),
      setItemAvailability: (input: SetItemAvailabilityInput) =>
        invoke(IPC_CHANNELS.MENU_SET_ITEM_AVAILABILITY, input),
    }),

    database: Object.freeze({
      getStatus: () => invoke(IPC_CHANNELS.DATABASE_GET_STATUS),
      runDeepCheck: () => invoke(IPC_CHANNELS.DATABASE_RUN_DEEP_CHECK),
      createBackup: () => invoke(IPC_CHANNELS.DATABASE_CREATE_BACKUP),
      listBackups: () => invoke(IPC_CHANNELS.DATABASE_LIST_BACKUPS),
    }),
  });
}
