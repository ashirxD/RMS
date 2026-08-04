import {
  APP_ERROR_CODES,
  BACKUP_REASONS,
  HEALTH_STATUSES,
  type DatabaseStatusDto,
} from '@rms/shared-types';
import { AppError, nowIso } from '@rms/shared-utils';

import { SYSTEM_SETTING_KEYS } from '@/database/schema';
import { toDatabaseError } from '@/database/sqlite-error';
import type { Logger } from '@/electron/main/logging/logger';
import type { SystemSettingRepository } from '@/repositories/settings.repository';

import type { MenuService } from '../menu/menu.service';
import type { SettingsService } from '../settings/settings.service';
import type { BackupService } from './backup.service';
import type { HealthCheckService } from './health-check.service';
import type { MigrationService } from './migration.service';
import type { SeedService } from './seed.service';
import type { SqliteConnectionService } from './sqlite-connection.service';

export interface DatabaseBootstrapDependencies {
  readonly connection: SqliteConnectionService;
  readonly migrations: MigrationService;
  readonly seed: SeedService;
  readonly health: HealthCheckService;
  readonly backups: BackupService;
  readonly settings: SettingsService;
  readonly menu: MenuService;
  readonly systemSettings: SystemSettingRepository;
  readonly logger: Logger;
}

export interface BootstrapResult {
  readonly schemaVersion: number;
  readonly appliedMigrations: readonly number[];
  readonly seeded: boolean;
  readonly health: DatabaseStatusDto;
  readonly categoryCount: number;
  readonly itemCount: number;
}

export interface DatabaseBootstrapService {
  /**
   * The startup sequence:
   *
   *   open -> migrate -> verify -> seed if empty -> load settings -> load menu
   *
   * Entirely synchronous. That is a hard constraint, not an accident: Sprint 1's
   * `createAppContainer()` is synchronous and returns `AppContainer`, so making
   * any step async would force that signature to change — which is the redesign
   * of Sprint 1 the brief forbids. better-sqlite3, `scryptSync`, `VACUUM INTO`
   * and the `fs` calls used here are all synchronous, so nothing here needs to
   * be otherwise.
   */
  run(): BootstrapResult;
  /** Records a clean shutdown so the next boot can skip the deep check. */
  markCleanShutdown(): void;
}

export function createDatabaseBootstrapService(
  dependencies: DatabaseBootstrapDependencies,
): DatabaseBootstrapService {
  const logger = dependencies.logger.child('bootstrap');

  /**
   * A daily safety net, taken only after the database is known to be healthy so
   * a damaged file is never snapshotted over a good one.
   */
  function maybeBackupDaily(): void {
    const last = dependencies.systemSettings.getString(SYSTEM_SETTING_KEYS.LAST_BACKUP_AT);
    const now = nowIso();
    if (last !== null && last.slice(0, 10) === now.slice(0, 10)) {
      return;
    }
    try {
      const backup = dependencies.backups.create(BACKUP_REASONS.STARTUP);
      dependencies.systemSettings.setString(SYSTEM_SETTING_KEYS.LAST_BACKUP_AT, now, now);
      logger.info('Daily backup created', { fileName: backup.fileName });
    } catch (error) {
      // A failed routine backup must not stop the restaurant trading. It shows
      // up as a degraded health check instead.
      logger.error('Startup backup failed', { error });
    }
  }

  function execute(): BootstrapResult {
    // 1. Open. Pragmas are asserted, not assumed, inside the connection.
    dependencies.connection.open();

    // 2. Migrate. Gated on a verified pre-migration backup, and refuses to
    //    retry a migration that already failed once.
    const migration = dependencies.migrations.migrate();
    if (migration.applied.length > 0) {
      logger.info('Schema upgraded', {
        applied: migration.applied,
        schemaVersion: migration.schemaVersion,
      });
    }
    if (migration.checksumMismatches.length > 0) {
      // A warning, never a refusal: this is developer-side drift and must not
      // stop a restaurant trading.
      logger.warn('Some applied upgrades differ from this build', {
        versions: migration.checksumMismatches,
      });
    }

    /*
     * Was the previous run clean?
     *
     * Read AFTER migrating, not before: on a first launch `system_settings`
     * does not exist until migration 0001 has created it, so reading it first
     * fails with "no such table" on every brand-new installation.
     */
    const uncleanShutdown =
      dependencies.systemSettings.getBoolean(SYSTEM_SETTING_KEYS.UNCLEAN_SHUTDOWN) ?? false;

    // 3. Verify. Deep only when the previous run did not shut down cleanly —
    //    integrity_check reads every page and would otherwise stall
    //    open-of-shift on a large database.
    if (uncleanShutdown) {
      logger.warn('The previous session did not shut down cleanly; running a full integrity check');
    }
    const health = uncleanShutdown ? dependencies.health.deepCheck() : dependencies.health.check();

    if (health.status === HEALTH_STATUSES.UNHEALTHY) {
      const failing = health.checks
        .filter((check) => check.status === HEALTH_STATUSES.UNHEALTHY)
        .map((check) => check.label);
      throw new AppError(
        APP_ERROR_CODES.DB_SCHEMA_INVALID,
        'The local database did not pass its startup checks and may be damaged.',
        { details: { failing } },
      );
    }

    // 4. Seed when empty.
    const seeded = dependencies.seed.seedIfEmpty();

    // 5. Load settings. Proves the configuration is usable *before* trading
    //    rather than at the first sale.
    const settings = dependencies.settings.requireSettings();

    // 6. Load the menu. Also exercises every row schema, so a mapper that has
    //    drifted from the schema fails here rather than mid-service.
    const menu = dependencies.menu.getMenu();

    // Mark the run as in progress; cleared by markCleanShutdown().
    dependencies.systemSettings.setBoolean(SYSTEM_SETTING_KEYS.UNCLEAN_SHUTDOWN, true, nowIso());

    maybeBackupDaily();

    logger.info('Database ready', {
      schemaVersion: migration.schemaVersion,
      seeded,
      currency: settings.currency,
      categories: menu.categories.length,
      items: menu.items.length,
      health: health.status,
    });

    return {
      schemaVersion: migration.schemaVersion,
      appliedMigrations: migration.applied,
      seeded,
      health,
      categoryCount: menu.categories.length,
      itemCount: menu.items.length,
    };
  }

  return {
    run(): BootstrapResult {
      try {
        return execute();
      } catch (error) {
        // Map any raw driver error that escaped a repository, so the startup
        // dialog can never display a table name or a SQL fragment.
        throw toDatabaseError(error);
      }
    },

    markCleanShutdown(): void {
      try {
        dependencies.systemSettings.setBoolean(
          SYSTEM_SETTING_KEYS.UNCLEAN_SHUTDOWN,
          false,
          nowIso(),
        );
      } catch (error) {
        logger.warn('Could not record a clean shutdown', { error });
      }
    },
  };
}
