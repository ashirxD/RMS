import type { RoleDto } from '@rms/shared-types';

import { getBridge, unwrapIpcResult } from '@/ipc/renderer/ipc-client';

/**
 * Renderer-side facade for roles.
 *
 * Read-only, because the IPC contract exposes exactly one role channel. The
 * approved plan calls for a role *dropdown* on the staff form, not a
 * role/permission editor — so no mutation is offered here, and adding one
 * would mean a new channel and a new service method first.
 */
export interface RoleClient {
  list(): Promise<readonly RoleDto[]>;
}

export function createRoleClient(): RoleClient {
  return {
    async list(): Promise<readonly RoleDto[]> {
      return unwrapIpcResult(await getBridge().role.list());
    },
  };
}
