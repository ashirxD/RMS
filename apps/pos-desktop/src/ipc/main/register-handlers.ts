import type { SystemService } from '@/services/system/system.service';
import { registerSystemHandlers } from './handlers/system.handlers';
import type { IpcRouter } from './ipc-router';

export interface IpcHandlerRegistryDependencies {
  readonly systemService: SystemService;
}

/**
 * The complete inventory of IPC surface the main process exposes.
 *
 * One call per domain. Reviewing this file answers "what can the UI ask the
 * privileged process to do?" without reading the rest of the codebase — which
 * is exactly the question a security review needs answered.
 */
export function registerIpcHandlers(
  router: IpcRouter,
  dependencies: IpcHandlerRegistryDependencies,
): void {
  registerSystemHandlers(router, { systemService: dependencies.systemService });

  // Sprint 2: registerOrderHandlers(router, { orderService });
  // Sprint 3: registerPrinterHandlers(router, { printerService });
  // Sprint 4: registerSyncHandlers(router, { syncService });
}
