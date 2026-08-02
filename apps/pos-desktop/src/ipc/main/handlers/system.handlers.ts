import { z } from 'zod';

import { IPC_CHANNELS } from '@rms/shared-types';

import type { SystemService } from '@/services/system/system.service';
import type { IpcRouter } from '../ipc-router';

export interface SystemHandlerDependencies {
  readonly systemService: SystemService;
}

/**
 * Bind the `system:*` channels.
 *
 * Handlers are controllers in the Clean Architecture sense: they translate a
 * transport message into a service call and nothing more. There is no branching
 * and no business rule here — if one appears, it belongs in the service.
 */
export function registerSystemHandlers(
  router: IpcRouter,
  dependencies: SystemHandlerDependencies,
): void {
  router.register(IPC_CHANNELS.SYSTEM_GET_APP_INFO, z.undefined(), () =>
    dependencies.systemService.getAppInfo(),
  );
}
