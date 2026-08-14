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

export {
  CURRENCY_EXPONENTS,
  isSupportedCurrency,
  RATE_SCALE_PPM,
  SUPPORTED_CURRENCY_CODES,
} from './money/money';
export type { CurrencyCode, MoneyDto } from './money/money';

export { UNITS_OF_MEASURE } from './menu/menu';
export type {
  CategoryDto,
  CreateCategoryInput,
  CreateMenuItemInput,
  MenuDto,
  MenuItemDto,
  SetItemAvailabilityInput,
  UnitOfMeasure,
  UpdateCategoryInput,
  UpdateMenuItemInput,
} from './menu/menu';

export { CHARGE_SCOPES } from './settings/settings';
export type {
  ChargeScope,
  CreateServiceChargeInput,
  CreateTaxSettingInput,
  RestaurantSettingsDto,
  ServiceChargeSettingDto,
  SettingsSnapshotDto,
  TaxSettingDto,
  UpdateRestaurantSettingsInput,
  UpdateServiceChargeInput,
  UpdateTaxSettingInput,
} from './settings/settings';

export { MEDIA_KINDS } from './media/media';
export type { MediaKind, SavedImageDto, SaveImageInput } from './media/media';

export { PRINTER_CONNECTION_TYPES, PRINTER_ROLES } from './printer/printer';
export type {
  CreatePrinterInput,
  PrinterConnectionType,
  PrinterDto,
  PrinterRole,
  UpdatePrinterInput,
} from './printer/printer';

export type {
  CreateUserInput,
  ResetUserPinInput,
  RoleDto,
  UpdateUserInput,
  UserDto,
} from './user/user';

export { ORDER_TYPES, PAYMENT_METHODS, UI_THEMES } from './system-settings/system-settings';
export type {
  OrderType,
  PaymentMethod,
  SystemSettingsDto,
  UiTheme,
  UpdateSystemSettingsInput,
} from './system-settings/system-settings';

export { BACKUP_REASONS, HEALTH_CHECK_IDS, HEALTH_STATUSES } from './database/database';
export type {
  AppliedMigrationDto,
  BackupDto,
  BackupListDto,
  BackupReason,
  DatabaseStatusDto,
  HealthCheckId,
  HealthCheckResultDto,
  HealthStatus,
  TableStatisticDto,
} from './database/database';

export { ALLOWED_IPC_CHANNELS, IPC_CHANNELS } from './ipc/channels';
export type { IpcChannelName } from './ipc/channels';
export type { IpcChannel, IpcContract, IpcRequest, IpcResponse } from './ipc/contract';
export type { IpcResult } from './ipc/envelope';
export { BRIDGE_NAMESPACE } from './ipc/bridge';
export type {
  DatabaseBridge,
  MediaBridge,
  MenuBridge,
  PrinterBridge,
  RmsBridge,
  RoleBridge,
  SettingsBridge,
  SystemBridge,
  SystemSettingsBridge,
  UserBridge,
} from './ipc/bridge';
