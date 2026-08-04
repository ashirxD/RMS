import type { BackupDto, BackupListDto, DatabaseStatusDto } from '@rms/shared-types';

import { getBridge, unwrapIpcResult } from '@/ipc/renderer/ipc-client';

/**
 * Renderer-side facade for database diagnostics.
 *
 * Read-only plus one explicit action. There is deliberately no migrate, no
 * reseed and no restore: those either run at startup or require a restart, and
 * neither belongs behind a button in a UI a cashier can reach.
 *
 * ## Why this folder is `diagnostics` and not `database`
 *
 * Sprint 1's convention maps a service folder onto its channel prefix, and
 * these are the `database:*` channels — so `services/database/` would be the
 * consistent name. It is deliberately not used: `src/database/**` is the
 * privileged SQLite adapter layer, and the ESLint zone that stops renderer code
 * reaching it matches on the path segment `database`. Naming a renderer folder
 * `database` would force that guard to be loosened, which is a bad trade for
 * naming consistency. The guard stays strict; this folder takes the clearer
 * name.
 */
export interface DiagnosticsClient {
  getStatus(): Promise<DatabaseStatusDto>;
  runDeepCheck(): Promise<DatabaseStatusDto>;
  createBackup(): Promise<BackupDto>;
  listBackups(): Promise<BackupListDto>;
}

export function createDiagnosticsClient(): DiagnosticsClient {
  return {
    async getStatus(): Promise<DatabaseStatusDto> {
      return unwrapIpcResult(await getBridge().database.getStatus());
    },
    async runDeepCheck(): Promise<DatabaseStatusDto> {
      return unwrapIpcResult(await getBridge().database.runDeepCheck());
    },
    async createBackup(): Promise<BackupDto> {
      return unwrapIpcResult(await getBridge().database.createBackup());
    },
    async listBackups(): Promise<BackupListDto> {
      return unwrapIpcResult(await getBridge().database.listBackups());
    },
  };
}
