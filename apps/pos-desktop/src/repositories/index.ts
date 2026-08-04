import type { CategoryRepository, MenuItemRepository } from './menu.repository';
import type { PrinterRepository } from './printer.repository';
import type {
  RestaurantSettingsRepository,
  ServiceChargeSettingRepository,
  SystemSettingRepository,
  TaxSettingRepository,
} from './settings.repository';
import type { RoleRepository, UserRepository } from './user.repository';

/**
 * Repository ports — the boundary that makes the roadmap tractable.
 *
 * A service depends on `MenuItemRepository`; it never sees SQL, never imports
 * the driver, and never knows a row exists. That inversion is what lets Sprint
 * 4 add an outbox decorator around every write without `MenuService` changing,
 * and what lets order rules be unit tested against an in-memory `Map`.
 */

export type { CategoryRepository, MenuItemRepository } from './menu.repository';
export type {
  RestaurantSettingsRepository,
  ServiceChargeSettingRepository,
  SystemSettingRepository,
  SystemSettingValueType,
  TaxSettingRepository,
} from './settings.repository';
export type {
  RoleRecord,
  RoleRepository,
  StoredCredential,
  UserRecord,
  UserRepository,
} from './user.repository';
export { PRINTER_CONNECTION_TYPES, PRINTER_ROLES } from './printer.repository';
export type {
  PrinterConnectionType,
  PrinterRecord,
  PrinterRepository,
  PrinterRole,
} from './printer.repository';

/**
 * The full set, injected into services as one object so the composition root
 * wires them in a single place.
 */
export interface Repositories {
  readonly categories: CategoryRepository;
  readonly menuItems: MenuItemRepository;
  readonly restaurantSettings: RestaurantSettingsRepository;
  readonly taxSettings: TaxSettingRepository;
  readonly serviceCharges: ServiceChargeSettingRepository;
  readonly systemSettings: SystemSettingRepository;
  readonly roles: RoleRepository;
  readonly users: UserRepository;
  readonly printers: PrinterRepository;
}
