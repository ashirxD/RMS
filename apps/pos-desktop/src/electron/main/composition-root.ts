import { app } from 'electron';

import {
  createCategorySqliteRepository,
  createMenuItemSqliteRepository,
} from '@/database/repositories/menu.sqlite-repository';
import { createPrinterSqliteRepository } from '@/database/repositories/printer.sqlite-repository';
import {
  createRestaurantSettingsSqliteRepository,
  createServiceChargeSqliteRepository,
  createSystemSettingSqliteRepository,
  createTaxSettingSqliteRepository,
} from '@/database/repositories/settings.sqlite-repository';
import {
  createRoleSqliteRepository,
  createUserSqliteRepository,
} from '@/database/repositories/user.sqlite-repository';
import { createIpcRouter, type IpcRouter } from '@/ipc/main/ipc-router';
import { registerIpcHandlers } from '@/ipc/main/register-handlers';
import type { Repositories } from '@/repositories';
import { createMediaService, type MediaService } from '@/services/media/media.service';
import { createMenuService, type MenuService } from '@/services/menu/menu.service';
import { createPrinterService, type PrinterService } from '@/services/printer/printer.service';
import { createSettingsService, type SettingsService } from '@/services/settings/settings.service';
import { createBackupService, type BackupService } from '@/services/sqlite/backup.service';
import {
  createDatabaseBootstrapService,
  type DatabaseBootstrapService,
} from '@/services/sqlite/database-bootstrap.service';
import {
  createHealthCheckService,
  type HealthCheckService,
} from '@/services/sqlite/health-check.service';
import { createMigrationService, type MigrationService } from '@/services/sqlite/migration.service';
import { createRestoreService, type RestoreService } from '@/services/sqlite/restore.service';
import { createSeedService, type SeedService } from '@/services/sqlite/seed.service';
import {
  createSqliteConnectionService,
  type SqliteConnectionService,
} from '@/services/sqlite/sqlite-connection.service';
import {
  createTransactionService,
  type TransactionService,
} from '@/services/sqlite/transaction.service';
import {
  createSystemSettingsService,
  type SystemSettingsService,
} from '@/services/system-settings/system-settings.service';
import { createSystemService, type SystemService } from '@/services/system/system.service';
import { createRoleService, type RoleService } from '@/services/user/role.service';
import { createUserService, type UserService } from '@/services/user/user.service';

import { createAppConfig, type AppConfig } from './config/app-config';
import { createConsoleLogger } from './logging/console-logger';
import { combineLoggers, createFileLogger } from './logging/file-logger';
import type { Logger } from './logging/logger';
import {
  resolveBackupDirectory,
  resolveDatabasePath,
  resolveDataDirectory,
  resolveLogDirectory,
  resolveMediaDirectory,
  resolveMigrationMarkerPath,
} from './paths';
import { createPinHasher } from './security/pin-hasher';
import { MainWindowController } from './window/main-window';

/**
 * Everything the running application is made of.
 *
 * Exposed as an interface so that a test can build a container from fakes and
 * exercise the whole main process without Electron.
 */
export interface AppContainer {
  readonly config: AppConfig;
  readonly logger: Logger;
  readonly ipcRouter: IpcRouter;
  readonly mainWindow: MainWindowController;
  readonly database: {
    readonly connection: SqliteConnectionService;
    readonly transactions: TransactionService;
    readonly migrations: MigrationService;
    readonly seed: SeedService;
    readonly health: HealthCheckService;
    readonly backups: BackupService;
    readonly restore: RestoreService;
    readonly bootstrap: DatabaseBootstrapService;
  };
  readonly repositories: Repositories;
  readonly services: {
    readonly system: SystemService;
    readonly settings: SettingsService;
    readonly menu: MenuService;
    readonly printer: PrinterService;
    readonly user: UserService;
    readonly role: RoleService;
    readonly systemSettings: SystemSettingsService;
    readonly media: MediaService;
  };
  dispose(): void;
}

/**
 * The composition root — the single place where concrete implementations are
 * chosen and wired together.
 *
 * No DI container library is used, and that is deliberate. Explicit constructor
 * injection is fully type-checked, needs no decorators or reflection metadata,
 * survives bundling and tree-shaking intact, and produces a stack trace that
 * points at real code. A container's advantage — automatic resolution — only
 * pays for itself at a scale of dependencies this application will not reach
 * for a long time, and it can be introduced behind this same function if it
 * ever does.
 *
 * **This function is purely constructive and synchronous.** It opens no files
 * and touches no database. The startup sequence runs separately, via
 * `container.database.bootstrap.run()` from `index.ts` after `app.whenReady()`.
 * Keeping construction and I/O apart is what allows `createAppContainer()` to
 * keep the synchronous signature Sprint 1 gave it.
 *
 * Repositories therefore receive a `() => Database` accessor rather than a
 * handle: at this point the connection is not open, and their prepared
 * statements cannot be compiled because the tables may not exist yet.
 */
export function createAppContainer(): AppContainer {
  const config = createAppConfig();

  // Console for a developer at a terminal; file for a packaged till, where
  // there is no console attached and a fatal error would otherwise leave no
  // trace at all.
  const logger = combineLoggers(
    createConsoleLogger({ minimumLevel: config.logLevel }),
    createFileLogger({ directory: resolveLogDirectory(), minimumLevel: config.logLevel }),
  );

  logger.info('Composing application', {
    environment: config.environment,
    isPackaged: config.isPackaged,
    logLevel: config.logLevel,
  });

  /* --- Infrastructure ------------------------------------------------------ */

  const dataDirectory = resolveDataDirectory();
  const connection = createSqliteConnectionService({
    databasePath: resolveDatabasePath(),
    logger,
  });
  const getDb = (): ReturnType<SqliteConnectionService['handle']> => connection.handle();
  const transactions = createTransactionService(connection);

  /* --- Repositories -------------------------------------------------------- */

  const repositories: Repositories = {
    categories: createCategorySqliteRepository(getDb),
    menuItems: createMenuItemSqliteRepository(getDb),
    restaurantSettings: createRestaurantSettingsSqliteRepository(getDb),
    taxSettings: createTaxSettingSqliteRepository(getDb),
    serviceCharges: createServiceChargeSqliteRepository(getDb),
    systemSettings: createSystemSettingSqliteRepository(getDb),
    roles: createRoleSqliteRepository(getDb),
    users: createUserSqliteRepository(getDb),
    printers: createPrinterSqliteRepository(getDb),
  };

  /* --- Application services ------------------------------------------------ */

  const backups = createBackupService({
    connection,
    logger,
    backupDirectory: resolveBackupDirectory(),
  });

  const migrations = createMigrationService({
    connection,
    logger,
    appVersion: app.getVersion(),
    markerPath: resolveMigrationMarkerPath(),
    // Migration is gated on a verified snapshot: a forward-only engine with no
    // backup has no recovery path when an upgrade fails on a customer machine.
    createPreMigrationBackup: (version) => backups.create('pre-migration', version).fileName,
  });

  const settings = createSettingsService({
    restaurantSettings: repositories.restaurantSettings,
    taxSettings: repositories.taxSettings,
    serviceCharges: repositories.serviceCharges,
    transactions,
    logger,
  });

  const menu = createMenuService({
    categories: repositories.categories,
    menuItems: repositories.menuItems,
    taxSettings: repositories.taxSettings,
    printers: repositories.printers,
    settings,
    transactions,
    logger,
  });

  const printer = createPrinterService({
    printers: repositories.printers,
    transactions,
    logger,
  });

  // One hasher, shared by the seed (which writes the first owner's PIN) and the
  // user service (which writes every subsequent one).
  const pinHasher = createPinHasher();

  const user = createUserService({
    users: repositories.users,
    roles: repositories.roles,
    pinHasher,
    transactions,
    logger,
  });

  const role = createRoleService({ roles: repositories.roles });

  const systemSettings = createSystemSettingsService({
    systemSettings: repositories.systemSettings,
    transactions,
    logger,
  });

  // Directory injected as a string, the same way the backup services take
  // theirs, so the service itself never depends on Electron's `app`.
  const media = createMediaService({ mediaDirectory: resolveMediaDirectory(), logger });

  const seed = createSeedService({
    repositories,
    transactions,
    pinHasher,
    logger,
    defaults: {
      restaurantName: 'My Restaurant',
      currency: 'GBP',
      locale: 'en-GB',
      timezone: 'UTC',
    },
  });

  const health = createHealthCheckService({
    connection,
    migrations,
    backups,
    systemSettings: repositories.systemSettings,
    dataDirectory,
    logger,
  });

  const restore = createRestoreService({
    connection,
    logger,
    backupDirectory: resolveBackupDirectory(),
  });

  const bootstrap = createDatabaseBootstrapService({
    connection,
    migrations,
    seed,
    health,
    backups,
    settings,
    menu,
    systemSettings: repositories.systemSettings,
    logger,
  });

  const system = createSystemService({ config });

  /* --- Transport ----------------------------------------------------------- */

  const ipcRouter = createIpcRouter({ config, logger });
  registerIpcHandlers(ipcRouter, {
    systemService: system,
    settingsService: settings,
    menuService: menu,
    healthCheckService: health,
    backupService: backups,
    systemSettings: repositories.systemSettings,
    printerService: printer,
    userService: user,
    roleService: role,
    systemSettingsService: systemSettings,
    mediaService: media,
  });

  /* --- Presentation -------------------------------------------------------- */

  const mainWindow = new MainWindowController({ config, logger });

  return {
    config,
    logger,
    ipcRouter,
    mainWindow,
    database: { connection, transactions, migrations, seed, health, backups, restore, bootstrap },
    repositories,
    services: { system, settings, menu, printer, user, role, systemSettings, media },

    dispose(): void {
      logger.info('Disposing application container');
      ipcRouter.dispose();
      // Order matters: record the clean shutdown while the connection is still
      // usable, then checkpoint the WAL and close so no -wal/-shm is left
      // holding a Windows file lock.
      if (connection.isOpen()) {
        bootstrap.markCleanShutdown();
      }
      connection.close();
    },
  };
}
