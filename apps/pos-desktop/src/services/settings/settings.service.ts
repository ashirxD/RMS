import {
  APP_ERROR_CODES,
  isSupportedCurrency,
  type CurrencyCode,
  type SettingsSnapshotDto,
  type UpdateRestaurantSettingsInput,
} from '@rms/shared-types';
import { AppError, nowIso } from '@rms/shared-utils';

import { RestaurantSettings } from '@/domain/settings/restaurant-settings';
import type { Logger } from '@/electron/main/logging/logger';
import type {
  RestaurantSettingsRepository,
  ServiceChargeSettingRepository,
  TaxSettingRepository,
} from '@/repositories/settings.repository';

import type { TransactionService } from '../sqlite/transaction.service';

export interface SettingsServiceDependencies {
  readonly restaurantSettings: RestaurantSettingsRepository;
  readonly taxSettings: TaxSettingRepository;
  readonly serviceCharges: ServiceChargeSettingRepository;
  readonly transactions: TransactionService;
  readonly logger: Logger;
}

export interface SettingsService {
  /** Everything the settings screen needs, in one read. */
  getSnapshot(): SettingsSnapshotDto;
  updateRestaurant(input: UpdateRestaurantSettingsInput): SettingsSnapshotDto;
  /**
   * The installation currency.
   *
   * Every stored `price_minor` is meaningless without it, so this is the single
   * point every money-reading path goes through.
   */
  currency(): CurrencyCode;
  /** Loaded at startup to prove the configuration is usable before trading. */
  requireSettings(): RestaurantSettings;
}

export function createSettingsService(dependencies: SettingsServiceDependencies): SettingsService {
  const logger = dependencies.logger.child('settings');

  function requireSettings(): RestaurantSettings {
    const settings = dependencies.restaurantSettings.find();
    if (settings === null) {
      throw new AppError(
        APP_ERROR_CODES.SETTINGS_NOT_CONFIGURED,
        'This terminal has not been set up yet.',
      );
    }
    return settings;
  }

  function snapshot(): SettingsSnapshotDto {
    return {
      restaurant: requireSettings().toDto(),
      taxes: dependencies.taxSettings.findAll().map((tax) => tax.toDto()),
      serviceCharges: dependencies.serviceCharges.findAll().map((charge) => charge.toDto()),
    };
  }

  return {
    getSnapshot: snapshot,
    requireSettings,

    currency(): CurrencyCode {
      return requireSettings().currency;
    },

    updateRestaurant(input: UpdateRestaurantSettingsInput): SettingsSnapshotDto {
      const existing = requireSettings();

      if (!isSupportedCurrency(input.currency)) {
        throw new AppError(
          APP_ERROR_CODES.SETTINGS_INVALID,
          'That currency is not supported by this installation.',
        );
      }

      /*
       * Changing the currency is refused, not silently applied.
       *
       * Every `price_minor` already stored is an integer in the *old*
       * currency's minor units. Switching GBP (exponent 2) to JPY (exponent 0)
       * would reinterpret 1000 as ¥1000 instead of £10.00 — a 100x error across
       * the whole menu with no exception raised anywhere. A currency change is
       * a migration that rewrites rows, not a field edit.
       */
      if (input.currency !== existing.currency) {
        throw new AppError(
          APP_ERROR_CODES.SETTINGS_INVALID,
          'The trading currency cannot be changed once prices exist. Contact support.',
          { details: { from: existing.currency, to: input.currency } },
        );
      }

      const updatedAt = nowIso();
      const next = RestaurantSettings.create({
        ...existing.toDto(),
        ...input,
        id: existing.id,
        updatedAt,
      });

      dependencies.transactions.run(() => {
        dependencies.restaurantSettings.update(next.toDto());
      });

      logger.info('Restaurant settings updated');
      return snapshot();
    },
  };
}
