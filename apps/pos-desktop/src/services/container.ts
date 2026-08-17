import { createDiagnosticsClient, type DiagnosticsClient } from './diagnostics/diagnostics.client';
import { createMediaClient, type MediaClient } from './media/media.client';
import { createMenuClient, type MenuClient } from './menu/menu.client';
import { createPrinterClient, type PrinterClient } from './printer/printer.client';
import { createSettingsClient, type SettingsClient } from './settings/settings.client';
import {
  createSystemSettingsClient,
  type SystemSettingsClient,
} from './system-settings/system-settings.client';
import { createSystemClient, type SystemClient } from './system/system.client';
import { createRoleClient, type RoleClient } from './user/role.client';
import { createUserClient, type UserClient } from './user/user.client';

/**
 * The renderer's dependency graph.
 *
 * Mirrors the main process composition root on the UI side of the bridge:
 * one place where concrete clients are constructed, so components receive
 * interfaces and never construct their own collaborators.
 *
 * One client per group on `RmsBridge`, so this list is the complete answer to
 * "what can the UI ask the privileged process to do?" — the renderer-side
 * counterpart to `register-handlers.ts`.
 */
export interface AppServices {
  readonly system: SystemClient;
  readonly settings: SettingsClient;
  readonly menu: MenuClient;
  readonly diagnostics: DiagnosticsClient;
  readonly printer: PrinterClient;
  readonly user: UserClient;
  readonly role: RoleClient;
  readonly systemSettings: SystemSettingsClient;
  readonly media: MediaClient;
}

export function createAppServices(): AppServices {
  return Object.freeze({
    system: createSystemClient(),
    settings: createSettingsClient(),
    menu: createMenuClient(),
    diagnostics: createDiagnosticsClient(),
    printer: createPrinterClient(),
    user: createUserClient(),
    role: createRoleClient(),
    systemSettings: createSystemSettingsClient(),
    media: createMediaClient(),
    // Sprint 3B: order: createOrderClient(), receipt: createReceiptClient(),
  });
}
