import { z } from 'zod';

import { BACKUP_REASONS, IPC_CHANNELS } from '@rms/shared-types';
import { nowIso } from '@rms/shared-utils';

import { SYSTEM_SETTING_KEYS } from '@/database/schema';
import type { SystemSettingRepository } from '@/repositories/settings.repository';
import type { BackupService } from '@/services/sqlite/backup.service';
import type { HealthCheckService } from '@/services/sqlite/health-check.service';

import type { IpcRouter } from '../ipc-router';

export interface DatabaseHandlerDependencies {
  readonly health: HealthCheckService;
  readonly backups: BackupService;
  readonly systemSettings: SystemSettingRepository;
}

/**
 * Diagnostics the operator can reach.
 *
 * Note which services are deliberately absent from the bridge:
 * `SqliteConnectionService`, `MigrationService`, `SeedService` and
 * `DatabaseBootstrapService` run during startup and have no channel at all. The
 * renderer cannot trigger a migration, a reseed, or a reconnect — those are not
 * operations a UI should be able to start.
 *
 * Restore is also absent: it swaps the database file and requires a restart, so
 * it belongs behind a deliberate recovery flow rather than a button.
 */
export function registerDatabaseHandlers(
  router: IpcRouter,
  dependencies: DatabaseHandlerDependencies,
): void {
  router.register(IPC_CHANNELS.DATABASE_GET_STATUS, z.undefined(), () =>
    dependencies.health.check(),
  );

  router.register(IPC_CHANNELS.DATABASE_RUN_DEEP_CHECK, z.undefined(), (_payload, context) => {
    context.logger.info('Operator requested a full integrity check');
    return dependencies.health.deepCheck();
  });

  router.register(IPC_CHANNELS.DATABASE_CREATE_BACKUP, z.undefined(), () => {
    const backup = dependencies.backups.create(BACKUP_REASONS.MANUAL);
    const now = nowIso();
    dependencies.systemSettings.setString(SYSTEM_SETTING_KEYS.LAST_BACKUP_AT, now, now);
    return backup;
  });

  router.register(IPC_CHANNELS.DATABASE_LIST_BACKUPS, z.undefined(), () =>
    dependencies.backups.list(),
  );
}
