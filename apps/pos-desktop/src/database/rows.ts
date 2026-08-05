import { z } from 'zod';

import { APP_ERROR_CODES } from '@rms/shared-types';
import { AppError } from '@rms/shared-utils';

/**
 * Zod schemas for every row shape this application reads.
 *
 * Sprint 1's architecture lists three places untyped data enters the system:
 * environment variables, IPC payloads, and backend responses. A SQLite row is a
 * fourth, and it was previously unguarded.
 *
 * `better-sqlite3` returns `unknown`. With `no-explicit-any` and the whole
 * `no-unsafe-*` family at error level, the only way a mapper can compile is a
 * bare `as MenuItemRow` assertion — an unchecked claim that the schema and the
 * mapper still agree. Rename a column in a later migration, forget the mapper,
 * and `Money.of(undefined)` yields a NaN price on a receipt while `tsc` stays
 * satisfied. Parsing turns that into a refuse-to-start at boot.
 */

/** SQLite has no boolean type; the schema stores 0 or 1 under a CHECK. */
const sqliteBoolean = z.union([z.literal(0), z.literal(1)]).transform((value) => value === 1);

const isoTimestamp = z.string().min(1);
const identifier = z.string().min(1);

export const roleRowSchema = z.object({
  id: identifier,
  code: z.string().min(1),
  name: z.string(),
  permissions: z.string(),
  is_system: sqliteBoolean,
  created_at: isoTimestamp,
  updated_at: isoTimestamp,
});
export type RoleRow = z.infer<typeof roleRowSchema>;

export const userRowSchema = z.object({
  id: identifier,
  role_id: identifier,
  employee_code: z.string().min(1),
  full_name: z.string(),
  is_active: sqliteBoolean,
  last_login_at: z.string().nullable(),
  created_at: isoTimestamp,
  updated_at: isoTimestamp,
  deleted_at: z.string().nullable(),
  display_name: z.string().nullable(),
});
export type UserRow = z.infer<typeof userRowSchema>;

/** Read only where a PIN is actually verified, never into a domain model. */
export const userCredentialRowSchema = z.object({
  id: identifier,
  pin_hash: z.string().min(1),
  pin_salt: z.string().min(1),
});
export type UserCredentialRow = z.infer<typeof userCredentialRowSchema>;

export const restaurantSettingsRowSchema = z.object({
  id: identifier,
  name: z.string(),
  legal_name: z.string().nullable(),
  address_line1: z.string().nullable(),
  address_line2: z.string().nullable(),
  city: z.string().nullable(),
  postal_code: z.string().nullable(),
  country_code: z.string().nullable(),
  phone: z.string().nullable(),
  email: z.string().nullable(),
  tax_registration_number: z.string().nullable(),
  currency_code: z.string().min(3),
  locale: z.string().min(2),
  timezone: z.string().min(1),
  receipt_header: z.string().nullable(),
  receipt_footer: z.string().nullable(),
  created_at: isoTimestamp,
  updated_at: isoTimestamp,
  branch_name: z.string().nullable(),
  logo_path: z.string().nullable(),
  whatsapp_number: z.string().nullable(),
  ntn: z.string().nullable(),
  is_active: sqliteBoolean,
});
export type RestaurantSettingsRow = z.infer<typeof restaurantSettingsRowSchema>;

const chargeScope = z.enum(['all', 'dine_in', 'takeaway', 'delivery']);

export const taxSettingRowSchema = z.object({
  id: identifier,
  code: z.string().min(1),
  name: z.string(),
  rate_ppm: z.number().int().min(0).max(1_000_000),
  is_inclusive: sqliteBoolean,
  scope: chargeScope,
  is_active: sqliteBoolean,
  sort_order: z.number().int(),
  created_at: isoTimestamp,
  updated_at: isoTimestamp,
});
export type TaxSettingRow = z.infer<typeof taxSettingRowSchema>;

export const serviceChargeSettingRowSchema = z.object({
  id: identifier,
  code: z.string().min(1),
  name: z.string(),
  rate_ppm: z.number().int().min(0).max(1_000_000),
  scope: chargeScope,
  is_taxable: sqliteBoolean,
  minimum_guests: z.number().int().min(1).nullable(),
  is_active: sqliteBoolean,
  sort_order: z.number().int(),
  created_at: isoTimestamp,
  updated_at: isoTimestamp,
  fixed_amount_minor: z.number().int().min(0).nullable(),
});
export type ServiceChargeSettingRow = z.infer<typeof serviceChargeSettingRowSchema>;

export const categoryRowSchema = z.object({
  id: identifier,
  parent_id: z.string().nullable(),
  name: z.string(),
  description: z.string().nullable(),
  color_hex: z.string().nullable(),
  sort_order: z.number().int(),
  is_active: sqliteBoolean,
  created_at: isoTimestamp,
  updated_at: isoTimestamp,
  deleted_at: z.string().nullable(),
  image_path: z.string().nullable(),
  icon: z.string().nullable(),
  is_visible: sqliteBoolean,
});
export type CategoryRow = z.infer<typeof categoryRowSchema>;

export const menuItemRowSchema = z.object({
  id: identifier,
  category_id: identifier,
  tax_setting_id: z.string().nullable(),
  sku: z.string().nullable(),
  name: z.string(),
  description: z.string().nullable(),
  // `.int()` is the last line of defence for the no-float money rule; the
  // STRICT table already rejects a REAL at write time.
  price_minor: z.number().int().min(0),
  unit_of_measure: z.enum(['each', 'gram', 'kilogram', 'millilitre', 'litre']),
  is_sold_by_weight: sqliteBoolean,
  is_available: sqliteBoolean,
  is_active: sqliteBoolean,
  preparation_seconds: z.number().int().min(0).nullable(),
  sort_order: z.number().int(),
  color_hex: z.string().nullable(),
  created_at: isoTimestamp,
  updated_at: isoTimestamp,
  deleted_at: z.string().nullable(),
  barcode: z.string().nullable(),
  cost_price_minor: z.number().int().min(0).nullable(),
  image_path: z.string().nullable(),
  is_featured: sqliteBoolean,
  size: z.string().nullable(),
  kitchen_printer_id: z.string().nullable(),
});
export type MenuItemRow = z.infer<typeof menuItemRowSchema>;

export const printerRowSchema = z.object({
  id: identifier,
  name: z.string(),
  connection_type: z.enum(['usb', 'serial', 'network', 'windows_spooler']),
  device_path: z.string().nullable(),
  host: z.string().nullable(),
  port: z.number().int().nullable(),
  role: z.enum(['receipt', 'kitchen', 'bar', 'label']),
  paper_width_mm: z.number().int().positive(),
  characters_per_line: z.number().int().positive(),
  codepage: z.string().nullable(),
  is_default: sqliteBoolean,
  is_active: sqliteBoolean,
  created_at: isoTimestamp,
  updated_at: isoTimestamp,
  location: z.string().nullable(),
  auto_cut: sqliteBoolean,
  cash_drawer_pulse: sqliteBoolean,
  copies: z.number().int().min(1).max(9),
});
export type PrinterRow = z.infer<typeof printerRowSchema>;

export const systemSettingRowSchema = z.object({
  key: z.string().min(1),
  value: z.string(),
  value_type: z.enum(['string', 'number', 'boolean', 'json']),
  description: z.string().nullable(),
  updated_at: isoTimestamp,
});
export type SystemSettingRow = z.infer<typeof systemSettingRowSchema>;

export const appliedMigrationRowSchema = z.object({
  version: z.number().int(),
  name: z.string(),
  checksum: z.string(),
  applied_at: isoTimestamp,
  app_version: z.string(),
  duration_ms: z.number().int(),
});
export type AppliedMigrationRow = z.infer<typeof appliedMigrationRowSchema>;

/**
 * Parse one row, raising a structured error that names the table but never
 * echoes the row's contents — a row can hold a customer's details.
 */
export function parseRow<TSchema extends z.ZodType>(
  schema: TSchema,
  row: unknown,
  table: string,
): z.infer<TSchema> {
  const result = schema.safeParse(row);
  if (!result.success) {
    throw new AppError(
      APP_ERROR_CODES.DB_ROW_INVALID,
      'A stored record does not match the expected format. The database may need repair.',
      { details: { table, issues: result.error.issues.map((issue) => issue.path.join('.')) } },
    );
  }
  return result.data;
}

export function parseRows<TSchema extends z.ZodType>(
  schema: TSchema,
  rows: readonly unknown[],
  table: string,
): z.infer<TSchema>[] {
  return rows.map((row) => parseRow(schema, row, table));
}
