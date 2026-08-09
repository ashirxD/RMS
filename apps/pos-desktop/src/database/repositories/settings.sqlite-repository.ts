import type {
  RestaurantSettingsDto,
  ServiceChargeSettingDto,
  TaxSettingDto,
} from '@rms/shared-types';

import type { RestaurantSettings } from '@/domain/settings/restaurant-settings';
import type { ServiceChargeSetting } from '@/domain/settings/service-charge-setting';
import type { TaxSetting } from '@/domain/settings/tax-setting';
import type {
  RestaurantSettingsRepository,
  ServiceChargeSettingRepository,
  SystemSettingRepository,
  SystemSettingValueType,
  TaxSettingRepository,
} from '@/repositories/settings.repository';

import { toRestaurantSettings, toServiceCharge, toSqliteBoolean, toTaxSetting } from '../mappers';
import {
  parseRow,
  parseRows,
  restaurantSettingsRowSchema,
  serviceChargeSettingRowSchema,
  systemSettingRowSchema,
  taxSettingRowSchema,
} from '../rows';
import { TABLES } from '../schema';
import { prepared, type DatabaseAccessor } from '../statement-cache';

const SETTINGS_COLUMNS = `id, name, legal_name, address_line1, address_line2, city, postal_code,
  country_code, phone, email, tax_registration_number, currency_code, locale, timezone,
  receipt_header, receipt_footer, created_at, updated_at, branch_name, logo_path,
  whatsapp_number, ntn, is_active`;

const TAX_COLUMNS = `id, code, name, rate_ppm, is_inclusive, scope, is_active, sort_order,
  created_at, updated_at`;

const CHARGE_COLUMNS = `id, code, name, rate_ppm, scope, is_taxable, minimum_guests, is_active,
  sort_order, created_at, updated_at, fixed_amount_minor`;

export function createRestaurantSettingsSqliteRepository(
  getDb: DatabaseAccessor,
): RestaurantSettingsRepository {
  return {
    find(): RestaurantSettings | null {
      // The schema guarantees at most one row, so LIMIT 1 is a formality that
      // also makes the intent obvious to a reader.
      const row = prepared(
        getDb(),
        `SELECT ${SETTINGS_COLUMNS} FROM ${TABLES.RESTAURANT_SETTINGS} LIMIT 1`,
      ).get();
      return row === undefined
        ? null
        : toRestaurantSettings(
            parseRow(restaurantSettingsRowSchema, row, TABLES.RESTAURANT_SETTINGS),
          );
    },

    insert(record: RestaurantSettingsDto): void {
      prepared(
        getDb(),
        `INSERT INTO ${TABLES.RESTAURANT_SETTINGS}
           (id, singleton_guard, name, legal_name, address_line1, address_line2, city,
            postal_code, country_code, phone, email, tax_registration_number, currency_code,
            locale, timezone, receipt_header, receipt_footer, created_at, updated_at,
            branch_name, logo_path, whatsapp_number, ntn, is_active)
         VALUES (@id, 1, @name, @legalName, @addressLine1, @addressLine2, @city,
                 @postalCode, @countryCode, @phone, @email, @taxRegistrationNumber, @currency,
                 @locale, @timezone, @receiptHeader, @receiptFooter, @createdAt, @updatedAt,
                 @branchName, @logoPath, @whatsappNumber, @ntn, @isActive)`,
      ).run(toSettingsParameters(record));
    },

    update(record: RestaurantSettingsDto): void {
      prepared(
        getDb(),
        `UPDATE ${TABLES.RESTAURANT_SETTINGS}
            SET name = @name, legal_name = @legalName, address_line1 = @addressLine1,
                address_line2 = @addressLine2, city = @city, postal_code = @postalCode,
                country_code = @countryCode, phone = @phone, email = @email,
                tax_registration_number = @taxRegistrationNumber, currency_code = @currency,
                locale = @locale, timezone = @timezone, receipt_header = @receiptHeader,
                receipt_footer = @receiptFooter, updated_at = @updatedAt,
                branch_name = @branchName, logo_path = @logoPath,
                whatsapp_number = @whatsappNumber, ntn = @ntn, is_active = @isActive
          WHERE id = @id`,
      ).run(toSettingsParameters(record));
    },
  };
}

function toSettingsParameters(
  record: RestaurantSettingsDto,
): Record<string, string | number | null> {
  return {
    id: record.id,
    name: record.name,
    legalName: record.legalName,
    addressLine1: record.addressLine1,
    addressLine2: record.addressLine2,
    city: record.city,
    postalCode: record.postalCode,
    countryCode: record.countryCode,
    phone: record.phone,
    email: record.email,
    taxRegistrationNumber: record.taxRegistrationNumber,
    currency: record.currency,
    locale: record.locale,
    timezone: record.timezone,
    receiptHeader: record.receiptHeader,
    receiptFooter: record.receiptFooter,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
    branchName: record.branchName,
    logoPath: record.logoPath,
    whatsappNumber: record.whatsappNumber,
    ntn: record.ntn,
    isActive: toSqliteBoolean(record.isActive),
  };
}

export function createTaxSettingSqliteRepository(getDb: DatabaseAccessor): TaxSettingRepository {
  return {
    findAll(): readonly TaxSetting[] {
      const rows = prepared(
        getDb(),
        `SELECT ${TAX_COLUMNS} FROM ${TABLES.TAX_SETTINGS} ORDER BY sort_order, code`,
      ).all();
      return parseRows(taxSettingRowSchema, rows, TABLES.TAX_SETTINGS).map(toTaxSetting);
    },

    findById(id: string): TaxSetting | null {
      const row = prepared(
        getDb(),
        `SELECT ${TAX_COLUMNS} FROM ${TABLES.TAX_SETTINGS} WHERE id = ?`,
      ).get(id);
      return row === undefined
        ? null
        : toTaxSetting(parseRow(taxSettingRowSchema, row, TABLES.TAX_SETTINGS));
    },

    findByCode(code: string): TaxSetting | null {
      const row = prepared(
        getDb(),
        `SELECT ${TAX_COLUMNS} FROM ${TABLES.TAX_SETTINGS} WHERE code = ?`,
      ).get(code);
      return row === undefined
        ? null
        : toTaxSetting(parseRow(taxSettingRowSchema, row, TABLES.TAX_SETTINGS));
    },

    insert(record: TaxSettingDto): void {
      prepared(
        getDb(),
        `INSERT INTO ${TABLES.TAX_SETTINGS}
           (id, code, name, rate_ppm, is_inclusive, scope, is_active, sort_order, created_at, updated_at)
         VALUES (@id, @code, @name, @ratePpm, @isInclusive, @scope, @isActive, @sortOrder, @createdAt, @updatedAt)`,
      ).run({
        id: record.id,
        code: record.code,
        name: record.name,
        ratePpm: record.ratePpm,
        isInclusive: toSqliteBoolean(record.isInclusive),
        scope: record.scope,
        isActive: toSqliteBoolean(record.isActive),
        sortOrder: record.sortOrder,
        createdAt: record.createdAt,
        updatedAt: record.updatedAt,
      });
    },

    update(record: TaxSettingDto): void {
      prepared(
        getDb(),
        `UPDATE ${TABLES.TAX_SETTINGS}
            SET code = @code, name = @name, rate_ppm = @ratePpm, is_inclusive = @isInclusive,
                scope = @scope, is_active = @isActive, sort_order = @sortOrder,
                updated_at = @updatedAt
          WHERE id = @id`,
      ).run({
        id: record.id,
        code: record.code,
        name: record.name,
        ratePpm: record.ratePpm,
        isInclusive: toSqliteBoolean(record.isInclusive),
        scope: record.scope,
        isActive: toSqliteBoolean(record.isActive),
        sortOrder: record.sortOrder,
        updatedAt: record.updatedAt,
      });
    },
  };
}

export function createServiceChargeSqliteRepository(
  getDb: DatabaseAccessor,
): ServiceChargeSettingRepository {
  return {
    findAll(): readonly ServiceChargeSetting[] {
      const rows = prepared(
        getDb(),
        `SELECT ${CHARGE_COLUMNS} FROM ${TABLES.SERVICE_CHARGE_SETTINGS} ORDER BY sort_order, code`,
      ).all();
      return parseRows(serviceChargeSettingRowSchema, rows, TABLES.SERVICE_CHARGE_SETTINGS).map(
        toServiceCharge,
      );
    },

    findById(id: string): ServiceChargeSetting | null {
      const row = prepared(
        getDb(),
        `SELECT ${CHARGE_COLUMNS} FROM ${TABLES.SERVICE_CHARGE_SETTINGS} WHERE id = ?`,
      ).get(id);
      return row === undefined
        ? null
        : toServiceCharge(
            parseRow(serviceChargeSettingRowSchema, row, TABLES.SERVICE_CHARGE_SETTINGS),
          );
    },

    insert(record: ServiceChargeSettingDto): void {
      prepared(
        getDb(),
        `INSERT INTO ${TABLES.SERVICE_CHARGE_SETTINGS}
           (id, code, name, rate_ppm, scope, is_taxable, minimum_guests, is_active, sort_order,
            created_at, updated_at, fixed_amount_minor)
         VALUES (@id, @code, @name, @ratePpm, @scope, @isTaxable, @minimumGuests, @isActive,
                 @sortOrder, @createdAt, @updatedAt, @fixedAmountMinor)`,
      ).run(toChargeParameters(record));
    },

    update(record: ServiceChargeSettingDto): void {
      prepared(
        getDb(),
        `UPDATE ${TABLES.SERVICE_CHARGE_SETTINGS}
            SET code = @code, name = @name, rate_ppm = @ratePpm, scope = @scope,
                is_taxable = @isTaxable, minimum_guests = @minimumGuests,
                is_active = @isActive, sort_order = @sortOrder, updated_at = @updatedAt,
                fixed_amount_minor = @fixedAmountMinor
          WHERE id = @id`,
      ).run(toChargeParameters(record));
    },
  };
}

function toChargeParameters(
  record: ServiceChargeSettingDto,
): Record<string, string | number | null> {
  return {
    id: record.id,
    code: record.code,
    name: record.name,
    ratePpm: record.ratePpm,
    scope: record.scope,
    isTaxable: toSqliteBoolean(record.isTaxable),
    minimumGuests: record.minimumGuests,
    isActive: toSqliteBoolean(record.isActive),
    sortOrder: record.sortOrder,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
    fixedAmountMinor: record.fixedAmountMinor,
  };
}

export function createSystemSettingSqliteRepository(
  getDb: DatabaseAccessor,
): SystemSettingRepository {
  function readRaw(key: string): string | null {
    const row = prepared(
      getDb(),
      `SELECT key, value, value_type, description, updated_at FROM ${TABLES.SYSTEM_SETTINGS}
        WHERE key = ?`,
    ).get(key);
    if (row === undefined) {
      return null;
    }
    return parseRow(systemSettingRowSchema, row, TABLES.SYSTEM_SETTINGS).value;
  }

  const repository: SystemSettingRepository = {
    getString: readRaw,

    getNumber(key: string): number | null {
      const raw = readRaw(key);
      if (raw === null) {
        return null;
      }
      const parsed = Number(raw);
      return Number.isFinite(parsed) ? parsed : null;
    },

    getBoolean(key: string): boolean | null {
      const raw = readRaw(key);
      if (raw === null) {
        return null;
      }
      return raw === 'true' || raw === '1';
    },

    set(key: string, value: string, valueType: SystemSettingValueType, updatedAt: string): void {
      prepared(
        getDb(),
        `INSERT INTO ${TABLES.SYSTEM_SETTINGS} (key, value, value_type, description, updated_at)
         VALUES (@key, @value, @valueType, NULL, @updatedAt)
         ON CONFLICT (key) DO UPDATE
           SET value = excluded.value, value_type = excluded.value_type,
               updated_at = excluded.updated_at`,
      ).run({ key, value, valueType, updatedAt });
    },

    setString(key: string, value: string, updatedAt: string): void {
      repository.set(key, value, 'string', updatedAt);
    },

    setNumber(key: string, value: number, updatedAt: string): void {
      repository.set(key, String(value), 'number', updatedAt);
    },

    setBoolean(key: string, value: boolean, updatedAt: string): void {
      repository.set(key, value ? 'true' : 'false', 'boolean', updatedAt);
    },

    remove(key: string): void {
      prepared(getDb(), `DELETE FROM ${TABLES.SYSTEM_SETTINGS} WHERE key = ?`).run(key);
    },
  };

  return repository;
}
