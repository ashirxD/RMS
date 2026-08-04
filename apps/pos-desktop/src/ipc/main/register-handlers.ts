import type { SystemSettingRepository } from '@/repositories/settings.repository';
import type { MenuService } from '@/services/menu/menu.service';
import type { SettingsService } from '@/services/settings/settings.service';
import type { BackupService } from '@/services/sqlite/backup.service';
import type { HealthCheckService } from '@/services/sqlite/health-check.service';
import type { SystemService } from '@/services/system/system.service';

import { registerDatabaseHandlers } from './handlers/database.handlers';
import { registerMenuHandlers } from './handlers/menu.handlers';
import { registerSettingsHandlers } from './handlers/settings.handlers';
import { registerSystemHandlers } from './handlers/system.handlers';
import type { IpcRouter } from './ipc-router';

export interface IpcHandlerRegistryDependencies {
  readonly systemService: SystemService;
  readonly settingsService: SettingsService;
  readonly menuService: MenuService;
  readonly healthCheckService: HealthCheckService;
  readonly backupService: BackupService;
  readonly systemSettings: SystemSettingRepository;
}

/**
 * The complete inventory of IPC surface the main process exposes.
 *
 * One call per domain. Reviewing this file answers "what can the UI ask the
 * privileged process to do?" without reading the rest of the codebase — which
 * is exactly the question a security review needs answered.
 *
 * Not registered, deliberately: migrations, seeding, connection management and
 * restore. Those run at startup or behind a recovery flow, and none of them is
 * something a renderer should be able to initiate.
 */
export function registerIpcHandlers(
  router: IpcRouter,
  dependencies: IpcHandlerRegistryDependencies,
): void {
  registerSystemHandlers(router, { systemService: dependencies.systemService });
  registerSettingsHandlers(router, { settingsService: dependencies.settingsService });
  registerMenuHandlers(router, { menuService: dependencies.menuService });
  registerDatabaseHandlers(router, {
    health: dependencies.healthCheckService,
    backups: dependencies.backupService,
    systemSettings: dependencies.systemSettings,
  });

  // Sprint 3: registerOrderHandlers(router, { orderService });
  // Sprint 3: registerPrinterHandlers(router, { printerService });
  // Sprint 4: registerSyncHandlers(router, { syncService });
}
