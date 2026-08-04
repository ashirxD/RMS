import { createDiagnosticsClient, type DiagnosticsClient } from './diagnostics/diagnostics.client';
import { createMenuClient, type MenuClient } from './menu/menu.client';
import { createSettingsClient, type SettingsClient } from './settings/settings.client';
import { createSystemClient, type SystemClient } from './system/system.client';

/**
 * The renderer's dependency graph.
 *
 * Mirrors the main process composition root on the UI side of the bridge:
 * one place where concrete clients are constructed, so components receive
 * interfaces and never construct their own collaborators.
 */
export interface AppServices {
  readonly system: SystemClient;
  readonly settings: SettingsClient;
  readonly menu: MenuClient;
  readonly diagnostics: DiagnosticsClient;
}

export function createAppServices(): AppServices {
  return Object.freeze({
    system: createSystemClient(),
    settings: createSettingsClient(),
    menu: createMenuClient(),
    diagnostics: createDiagnosticsClient(),
    // Sprint 3: order: createOrderClient(), printer: createPrinterClient(),
  });
}
