import {
  APP_ERROR_CODES,
  isSupportedCurrency,
  type CreateServiceChargeInput,
  type CreateTaxSettingInput,
  type CurrencyCode,
  type ServiceChargeSettingDto,
  type SettingsSnapshotDto,
  type TaxSettingDto,
  type UpdateRestaurantSettingsInput,
  type UpdateServiceChargeInput,
  type UpdateTaxSettingInput,
} from '@rms/shared-types';
import { AppError, createId, nowIso } from '@rms/shared-utils';

import { RestaurantSettings } from '@/domain/settings/restaurant-settings';
import { ServiceChargeSetting } from '@/domain/settings/service-charge-setting';
import { TaxSetting } from '@/domain/settings/tax-setting';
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

  /* --- Tax configuration -------------------------------------------------- */
  createTaxSetting(input: CreateTaxSettingInput): TaxSettingDto;
  updateTaxSetting(input: UpdateTaxSettingInput): TaxSettingDto;

  /* --- Service charge configuration --------------------------------------- */
  createServiceCharge(input: CreateServiceChargeInput): ServiceChargeSettingDto;
  updateServiceCharge(input: UpdateServiceChargeInput): ServiceChargeSettingDto;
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

  function requireTaxSetting(id: string): TaxSetting {
    const tax = dependencies.taxSettings.findById(id);
    if (tax === null) {
      throw new AppError(APP_ERROR_CODES.SETTINGS_TAX_NOT_FOUND, 'That tax rate no longer exists.');
    }
    return tax;
  }

  function requireServiceCharge(id: string): ServiceChargeSetting {
    const charge = dependencies.serviceCharges.findById(id);
    if (charge === null) {
      throw new AppError(
        APP_ERROR_CODES.SETTINGS_SERVICE_CHARGE_NOT_FOUND,
        'That service charge no longer exists.',
      );
    }
    return charge;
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
      const current = existing.toDto();
      /*
       * The Sprint 3A fields are optional on the input: a caller that omits one
       * (today's IPC payload sends none of them) keeps the stored value, while
       * an explicit `null` clears it. `!== undefined` distinguishes the two;
       * `??` cannot, because it would treat a deliberate `null` as "not set".
       * They are assigned after `...input` so the concrete value wins over the
       * spread's optional-typed one.
       */
      const next = RestaurantSettings.create({
        ...current,
        ...input,
        id: existing.id,
        branchName: input.branchName !== undefined ? input.branchName : current.branchName,
        logoPath: input.logoPath !== undefined ? input.logoPath : current.logoPath,
        whatsappNumber:
          input.whatsappNumber !== undefined ? input.whatsappNumber : current.whatsappNumber,
        ntn: input.ntn !== undefined ? input.ntn : current.ntn,
        isActive: input.isActive ?? current.isActive,
        updatedAt,
      });

      dependencies.transactions.run(() => {
        dependencies.restaurantSettings.update(next.toDto());
      });

      logger.info('Restaurant settings updated');
      return snapshot();
    },

    createTaxSetting(input: CreateTaxSettingInput): TaxSettingDto {
      const now = nowIso();
      // Domain enforces 0 <= ratePpm <= 1_000_000 and a non-empty code.
      const tax = TaxSetting.create({
        id: createId(),
        code: input.code.trim(),
        name: input.name.trim(),
        ratePpm: input.ratePpm,
        isInclusive: input.isInclusive,
        scope: input.scope,
        isActive: true,
        sortOrder: input.sortOrder ?? dependencies.taxSettings.findAll().length,
        createdAt: now,
        updatedAt: now,
      });

      dependencies.transactions.run(() => {
        // A friendlier failure than surfacing the ux_tax_settings_code unique
        // index as a generic DB_CONSTRAINT_VIOLATION. Inside the transaction so
        // the check and the insert cannot race another writer.
        if (dependencies.taxSettings.findByCode(tax.code) !== null) {
          throw new AppError(
            APP_ERROR_CODES.SETTINGS_INVALID,
            'A tax rate with that code already exists.',
          );
        }
        dependencies.taxSettings.insert(tax.toDto());
      });

      logger.info('Tax setting created', { id: tax.id });
      return tax.toDto();
    },

    updateTaxSetting(input: UpdateTaxSettingInput): TaxSettingDto {
      return dependencies.transactions.run(() => {
        const existing = requireTaxSetting(input.id);
        const withCode = dependencies.taxSettings.findByCode(input.code.trim());
        if (withCode !== null && withCode.id !== existing.id) {
          throw new AppError(
            APP_ERROR_CODES.SETTINGS_INVALID,
            'A tax rate with that code already exists.',
          );
        }
        // Rebuild through the factory so every invariant is re-checked; the
        // immutable creation timestamp is spread through untouched.
        const next = TaxSetting.create({
          ...existing.toDto(),
          code: input.code.trim(),
          name: input.name.trim(),
          ratePpm: input.ratePpm,
          isInclusive: input.isInclusive,
          scope: input.scope,
          isActive: input.isActive,
          sortOrder: input.sortOrder ?? existing.toDto().sortOrder,
          updatedAt: nowIso(),
        });
        dependencies.taxSettings.update(next.toDto());
        return next.toDto();
      });
    },

    createServiceCharge(input: CreateServiceChargeInput): ServiceChargeSettingDto {
      const now = nowIso();
      // Domain enforces the rate range, the minimum-guests floor, and the
      // "percentage or fixed, never both" rule.
      const charge = ServiceChargeSetting.create({
        id: createId(),
        code: input.code.trim(),
        name: input.name.trim(),
        ratePpm: input.ratePpm,
        scope: input.scope,
        isTaxable: input.isTaxable,
        minimumGuests: input.minimumGuests ?? null,
        fixedAmountMinor: input.fixedAmountMinor ?? null,
        isActive: true,
        sortOrder: input.sortOrder ?? dependencies.serviceCharges.findAll().length,
        createdAt: now,
        updatedAt: now,
      });

      dependencies.transactions.run(() => {
        // The port has no findByCode (unlike tax), so the pre-check scans the
        // handful of existing charges rather than adding a repository method.
        if (hasServiceChargeCode(charge.code, null)) {
          throw new AppError(
            APP_ERROR_CODES.SETTINGS_INVALID,
            'A service charge with that code already exists.',
          );
        }
        dependencies.serviceCharges.insert(charge.toDto());
      });

      logger.info('Service charge created', { id: charge.id });
      return charge.toDto();
    },

    updateServiceCharge(input: UpdateServiceChargeInput): ServiceChargeSettingDto {
      return dependencies.transactions.run(() => {
        const existing = requireServiceCharge(input.id);
        if (hasServiceChargeCode(input.code.trim(), existing.id)) {
          throw new AppError(
            APP_ERROR_CODES.SETTINGS_INVALID,
            'A service charge with that code already exists.',
          );
        }
        const next = ServiceChargeSetting.create({
          ...existing.toDto(),
          code: input.code.trim(),
          name: input.name.trim(),
          ratePpm: input.ratePpm,
          scope: input.scope,
          isTaxable: input.isTaxable,
          minimumGuests: input.minimumGuests ?? null,
          fixedAmountMinor: input.fixedAmountMinor ?? null,
          isActive: input.isActive,
          sortOrder: input.sortOrder ?? existing.toDto().sortOrder,
          updatedAt: nowIso(),
        });
        dependencies.serviceCharges.update(next.toDto());
        return next.toDto();
      });
    },
  };

  /** True when another charge (excluding `exceptId`) already uses `code`, case-insensitively. */
  function hasServiceChargeCode(code: string, exceptId: string | null): boolean {
    const normalised = code.trim().toLowerCase();
    return dependencies.serviceCharges
      .findAll()
      .some((charge) => charge.id !== exceptId && charge.code.toLowerCase() === normalised);
  }
}
