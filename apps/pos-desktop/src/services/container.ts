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
}

export function createAppServices(): AppServices {
  return Object.freeze({
    system: createSystemClient(),
    // Sprint 2: order: createOrderClient(),
    // Sprint 3: printer: createPrinterClient(),
  });
}
