import type {
  RestaurantSettingsDto,
  ServiceChargeSettingDto,
  TaxSettingDto,
} from '@rms/shared-types';

import type { RestaurantSettings } from '@/domain/settings/restaurant-settings';
import type { ServiceChargeSetting } from '@/domain/settings/service-charge-setting';
import type { TaxSetting } from '@/domain/settings/tax-setting';

export interface RestaurantSettingsRepository {
  /** `null` before the database has been seeded. */
  find(): RestaurantSettings | null;
  insert(record: RestaurantSettingsDto): void;
  update(record: RestaurantSettingsDto): void;
}

export interface TaxSettingRepository {
  findAll(): readonly TaxSetting[];
  findById(id: string): TaxSetting | null;
  findByCode(code: string): TaxSetting | null;
  insert(record: TaxSettingDto): void;
  update(record: TaxSettingDto): void;
}

export interface ServiceChargeSettingRepository {
  findAll(): readonly ServiceChargeSetting[];
  findById(id: string): ServiceChargeSetting | null;
  insert(record: ServiceChargeSettingDto): void;
  update(record: ServiceChargeSettingDto): void;
}

export type SystemSettingValueType = 'string' | 'number' | 'boolean' | 'json';

/**
 * Operational key/value state the application manages.
 *
 * Deliberately separate from `RestaurantSettingsRepository`: that is
 * owner-facing business configuration edited through a settings screen, this is
 * runtime state such as the clean-shutdown flag, the last verified backup
 * timestamp and the till number.
 */
export interface SystemSettingRepository {
  getString(key: string): string | null;
  getNumber(key: string): number | null;
  getBoolean(key: string): boolean | null;
  set(key: string, value: string, valueType: SystemSettingValueType, updatedAt: string): void;
  setString(key: string, value: string, updatedAt: string): void;
  setNumber(key: string, value: number, updatedAt: string): void;
  setBoolean(key: string, value: boolean, updatedAt: string): void;
  remove(key: string): void;
}
