import { createIpcRouter, type IpcRouter } from '@/ipc/main/ipc-router';
import { registerIpcHandlers } from '@/ipc/main/register-handlers';
import { createSystemService, type SystemService } from '@/services/system/system.service';

import { createAppConfig, type AppConfig } from './config/app-config';
import { createConsoleLogger } from './logging/console-logger';
import type { Logger } from './logging/logger';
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
  readonly services: {
    readonly system: SystemService;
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
 * Construction order is dependency order: configuration, then logging, then
 * services, then the transport that exposes them.
 */
export function createAppContainer(): AppContainer {
  const config = createAppConfig();
  const logger = createConsoleLogger({ minimumLevel: config.logLevel });

  logger.info('Composing application', {
    environment: config.environment,
    isPackaged: config.isPackaged,
    logLevel: config.logLevel,
  });

  // --- Application services ------------------------------------------------
  // Sprint 2 adds the SQLite connection and repositories here, then injects
  // those repositories into the order and settings services. Nothing above or
  // below this block changes when that happens.
  const system = createSystemService({ config });

  // --- Transport -----------------------------------------------------------
  const ipcRouter = createIpcRouter({ config, logger });
  registerIpcHandlers(ipcRouter, { systemService: system });

  // --- Presentation --------------------------------------------------------
  const mainWindow = new MainWindowController({ config, logger });

  return {
    config,
    logger,
    ipcRouter,
    mainWindow,
    services: { system },
    dispose(): void {
      logger.info('Disposing application container');
      ipcRouter.dispose();
      // Sprint 2: close the SQLite connection here so WAL checkpoints flush
      // before the process exits.
    },
  };
}
