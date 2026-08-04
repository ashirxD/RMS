import { APP_ERROR_CODES, type CurrencyCode } from '@rms/shared-types';
import { AppError, createId, nowIso } from '@rms/shared-utils';

import { buildSeedPayload } from '@/database/seed/initial-data';
import type { PinHasher } from '@/electron/main/security/pin-hasher';
import type { Logger } from '@/electron/main/logging/logger';
import type { Repositories } from '@/repositories';

import type { TransactionService } from './transaction.service';

export interface SeedDefaults {
  readonly restaurantName: string;
  readonly currency: CurrencyCode;
  readonly locale: string;
  readonly timezone: string;
}

export interface SeedServiceDependencies {
  readonly repositories: Repositories;
  readonly transactions: TransactionService;
  readonly pinHasher: PinHasher;
  readonly logger: Logger;
  readonly defaults: SeedDefaults;
}

export interface SeedService {
  /** Seeds only when the database is empty. Returns whether it did. */
  seedIfEmpty(): boolean;
}

export function createSeedService(dependencies: SeedServiceDependencies): SeedService {
  const logger = dependencies.logger.child('seed');

  return {
    seedIfEmpty(): boolean {
      /*
       * Emptiness is decided on two signals, not one.
       *
       * "No settings row" alone is not enough: if a previous seed failed part
       * way through — it cannot, because it is one transaction, but a future
       * change could split it — re-running would collide on the roles. Checking
       * users too makes the guard robust to that.
       */
      if (
        dependencies.repositories.restaurantSettings.find() !== null ||
        dependencies.repositories.users.count() > 0
      ) {
        return false;
      }

      logger.info('Database is empty; inserting initial data');

      const payload = buildSeedPayload({
        newId: createId,
        now: nowIso(),
        currency: dependencies.defaults.currency,
        locale: dependencies.defaults.locale,
        timezone: dependencies.defaults.timezone,
        restaurantName: dependencies.defaults.restaurantName,
      });

      const credential = dependencies.pinHasher.hash(payload.owner.pin);

      try {
        // One transaction. A half-seeded database is worse than an unseeded
        // one, because the emptiness guard above would then skip the retry.
        dependencies.transactions.run(() => {
          const repositories = dependencies.repositories;

          for (const role of payload.roles) {
            repositories.roles.insert(role);
          }
          repositories.users.insert(payload.owner.record, {
            pinHash: credential.hash,
            pinSalt: credential.salt,
          });
          repositories.restaurantSettings.insert(payload.settings);
          for (const tax of payload.taxes) {
            repositories.taxSettings.insert(tax);
          }
          for (const charge of payload.serviceCharges) {
            repositories.serviceCharges.insert(charge);
          }
          for (const category of payload.categories) {
            repositories.categories.insert(category);
          }
          for (const item of payload.items) {
            repositories.menuItems.insert(item);
          }
          for (const printer of payload.printers) {
            repositories.printers.insert(printer);
          }
        });
      } catch (error) {
        throw error instanceof AppError
          ? error
          : new AppError(APP_ERROR_CODES.DB_SEED_FAILED, 'The initial data could not be created.', {
              cause: error,
            });
      }

      logger.info('Initial data inserted', {
        roles: payload.roles.length,
        categories: payload.categories.length,
        items: payload.items.length,
      });
      return true;
    },
  };
}
