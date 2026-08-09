import {
  APP_ERROR_CODES,
  isSupportedCurrency,
  type CategoryDto,
  type CurrencyCode,
  type MenuItemDto,
  type PrinterDto,
  type RestaurantSettingsDto,
  type ServiceChargeSettingDto,
  type TaxSettingDto,
} from '@rms/shared-types';
import { AppError } from '@rms/shared-utils';

import { Category } from '@/domain/menu/category';
import { MenuItem } from '@/domain/menu/menu-item';
import { Money } from '@/domain/money/money';
import { Printer } from '@/domain/printer/printer';
import { RestaurantSettings } from '@/domain/settings/restaurant-settings';
import { ServiceChargeSetting } from '@/domain/settings/service-charge-setting';
import { TaxSetting } from '@/domain/settings/tax-setting';
import { isPermission, type Permission } from '@/domain/user/permissions';
import { Role } from '@/domain/user/role';
import { User } from '@/domain/user/user';

import type {
  CategoryRow,
  MenuItemRow,
  PrinterRow,
  RestaurantSettingsRow,
  RoleRow,
  ServiceChargeSettingRow,
  TaxSettingRow,
  UserRow,
} from './rows';

/**
 * Row <-> domain translation.
 *
 * The only place that knows both `snake_case` columns and `camelCase` models.
 * Rows arriving here have already been Zod-parsed, so these functions may treat
 * their inputs as well-formed.
 */

/* --- Booleans ----------------------------------------------------------- */

/** SQLite stores booleans as 0/1 under a CHECK constraint. */
export function toSqliteBoolean(value: boolean): 0 | 1 {
  return value ? 1 : 0;
}

/* --- Settings ------------------------------------------------------------ */

function assertCurrency(code: string): CurrencyCode {
  if (!isSupportedCurrency(code)) {
    throw new AppError(
      APP_ERROR_CODES.SETTINGS_INVALID,
      'This installation is configured with a currency the application does not support.',
      { details: { currency: code } },
    );
  }
  return code;
}

export function toRestaurantSettingsDto(row: RestaurantSettingsRow): RestaurantSettingsDto {
  return {
    id: row.id,
    name: row.name,
    legalName: row.legal_name,
    addressLine1: row.address_line1,
    addressLine2: row.address_line2,
    city: row.city,
    postalCode: row.postal_code,
    countryCode: row.country_code,
    phone: row.phone,
    email: row.email,
    taxRegistrationNumber: row.tax_registration_number,
    currency: assertCurrency(row.currency_code),
    locale: row.locale,
    timezone: row.timezone,
    receiptHeader: row.receipt_header,
    receiptFooter: row.receipt_footer,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    branchName: row.branch_name,
    logoPath: row.logo_path,
    whatsappNumber: row.whatsapp_number,
    ntn: row.ntn,
    isActive: row.is_active,
  };
}

export function toRestaurantSettings(row: RestaurantSettingsRow): RestaurantSettings {
  return RestaurantSettings.create(toRestaurantSettingsDto(row));
}

export function toTaxSettingDto(row: TaxSettingRow): TaxSettingDto {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    ratePpm: row.rate_ppm,
    isInclusive: row.is_inclusive,
    scope: row.scope,
    isActive: row.is_active,
    sortOrder: row.sort_order,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function toTaxSetting(row: TaxSettingRow): TaxSetting {
  return TaxSetting.create(toTaxSettingDto(row));
}

export function toServiceChargeDto(row: ServiceChargeSettingRow): ServiceChargeSettingDto {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    ratePpm: row.rate_ppm,
    scope: row.scope,
    isTaxable: row.is_taxable,
    minimumGuests: row.minimum_guests,
    isActive: row.is_active,
    sortOrder: row.sort_order,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    fixedAmountMinor: row.fixed_amount_minor,
  };
}

export function toServiceCharge(row: ServiceChargeSettingRow): ServiceChargeSetting {
  return ServiceChargeSetting.create(toServiceChargeDto(row));
}

/* --- Menu ---------------------------------------------------------------- */

export function toCategoryDto(row: CategoryRow): CategoryDto {
  return {
    id: row.id,
    parentId: row.parent_id,
    name: row.name,
    description: row.description,
    colorHex: row.color_hex,
    sortOrder: row.sort_order,
    isActive: row.is_active,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    imagePath: row.image_path,
    icon: row.icon,
    isVisible: row.is_visible,
  };
}

export function toCategory(row: CategoryRow): Category {
  return Category.create(toCategoryDto(row));
}

/**
 * Menu items need the installation currency to interpret `price_minor`.
 *
 * The currency is deliberately NOT a column on `menu_items`: a per-row currency
 * without its exponent cannot interpret a minor-unit integer, and a row-level
 * code that disagrees with the settings row is a 100x error with no exception.
 * One currency per till, held in one place.
 */
export function toMenuItem(row: MenuItemRow, currency: CurrencyCode): MenuItem {
  return MenuItem.create({
    id: row.id,
    categoryId: row.category_id,
    sku: row.sku,
    barcode: row.barcode,
    name: row.name,
    description: row.description,
    price: Money.of(row.price_minor, currency),
    costPriceMinor: row.cost_price_minor,
    taxSettingId: row.tax_setting_id,
    kitchenPrinterId: row.kitchen_printer_id,
    unitOfMeasure: row.unit_of_measure,
    isSoldByWeight: row.is_sold_by_weight,
    isAvailable: row.is_available,
    isActive: row.is_active,
    isFeatured: row.is_featured,
    preparationSeconds: row.preparation_seconds,
    sortOrder: row.sort_order,
    colorHex: row.color_hex,
    imagePath: row.image_path,
    size: row.size,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  });
}

export function toMenuItemDto(row: MenuItemRow, currency: CurrencyCode): MenuItemDto {
  return toMenuItem(row, currency).toDto();
}

/* --- Users --------------------------------------------------------------- */

/**
 * Role permissions are stored as a JSON array. Unknown entries are dropped
 * rather than throwing: a downgrade after a release that added a permission
 * would otherwise make every role unreadable and lock the restaurant out.
 */
export function parsePermissions(raw: string): readonly Permission[] {
  let decoded: unknown;
  try {
    decoded = JSON.parse(raw);
  } catch {
    throw new AppError(
      APP_ERROR_CODES.DB_ROW_INVALID,
      'A stored role could not be read. The database may need repair.',
    );
  }
  if (!Array.isArray(decoded)) {
    throw new AppError(
      APP_ERROR_CODES.DB_ROW_INVALID,
      'A stored role could not be read. The database may need repair.',
    );
  }
  return decoded.filter(
    (entry): entry is Permission => typeof entry === 'string' && isPermission(entry),
  );
}

export function toRole(row: RoleRow): Role {
  return Role.create({
    id: row.id,
    code: row.code,
    name: row.name,
    permissions: parsePermissions(row.permissions),
    isSystem: row.is_system,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  });
}

export function toUser(row: UserRow): User {
  return User.create({
    id: row.id,
    roleId: row.role_id,
    employeeCode: row.employee_code,
    fullName: row.full_name,
    displayName: row.display_name,
    isActive: row.is_active,
    lastLoginAt: row.last_login_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  });
}

/* --- Printers ------------------------------------------------------------ */

export function toPrinterDto(row: PrinterRow): PrinterDto {
  return {
    id: row.id,
    name: row.name,
    connectionType: row.connection_type,
    devicePath: row.device_path,
    host: row.host,
    port: row.port,
    role: row.role,
    paperWidthMm: row.paper_width_mm,
    charactersPerLine: row.characters_per_line,
    codepage: row.codepage,
    isDefault: row.is_default,
    isActive: row.is_active,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    location: row.location,
    autoCut: row.auto_cut,
    cashDrawerPulse: row.cash_drawer_pulse,
    copies: row.copies,
  };
}

export function toPrinter(row: PrinterRow): Printer {
  return Printer.create(toPrinterDto(row));
}
