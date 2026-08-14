import type { SystemSettingRepository } from '@/repositories/settings.repository';
import type { MediaService } from '@/services/media/media.service';
import type { MenuService } from '@/services/menu/menu.service';
import type { PrinterService } from '@/services/printer/printer.service';
import type { SettingsService } from '@/services/settings/settings.service';
import type { BackupService } from '@/services/sqlite/backup.service';
import type { HealthCheckService } from '@/services/sqlite/health-check.service';
import type { SystemSettingsService } from '@/services/system-settings/system-settings.service';
import type { SystemService } from '@/services/system/system.service';
import type { RoleService } from '@/services/user/role.service';
import type { UserService } from '@/services/user/user.service';

import { registerDatabaseHandlers } from './handlers/database.handlers';
import { registerMediaHandlers } from './handlers/media.handlers';
import { registerMenuHandlers } from './handlers/menu.handlers';
import { registerPrinterHandlers } from './handlers/printer.handlers';
import { registerSettingsHandlers } from './handlers/settings.handlers';
import { registerSystemSettingsHandlers } from './handlers/system-settings.handlers';
import { registerSystemHandlers } from './handlers/system.handlers';
import { registerUserHandlers } from './handlers/user.handlers';
import type { IpcRouter } from './ipc-router';

export interface IpcHandlerRegistryDependencies {
  readonly systemService: SystemService;
  readonly settingsService: SettingsService;
  readonly menuService: MenuService;
  readonly healthCheckService: HealthCheckService;
  readonly backupService: BackupService;
  readonly systemSettings: SystemSettingRepository;
  readonly printerService: PrinterService;
  readonly userService: UserService;
  readonly roleService: RoleService;
  readonly systemSettingsService: SystemSettingsService;
  readonly mediaService: MediaService;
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
 * something a renderer should be able to initiate. Nor is user soft-delete, or
 * any printing operation — see `docs/sprints/sprint-3a-5-ipc-audit.md` §7.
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
  registerPrinterHandlers(router, { printerService: dependencies.printerService });
  registerUserHandlers(router, {
    userService: dependencies.userService,
    roleService: dependencies.roleService,
  });
  registerSystemSettingsHandlers(router, {
    systemSettingsService: dependencies.systemSettingsService,
  });
  registerMediaHandlers(router, { mediaService: dependencies.mediaService });

  // Sprint 3B: registerOrderHandlers(router, { orderService });
  // Sprint 3B: registerReceiptHandlers(router, { receiptService });
  // Sprint 4: registerSyncHandlers(router, { syncService });
}
