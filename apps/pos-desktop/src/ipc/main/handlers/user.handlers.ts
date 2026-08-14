import { z } from 'zod';

import { IPC_CHANNELS } from '@rms/shared-types';

import type { RoleService } from '@/services/user/role.service';
import type { UserService } from '@/services/user/user.service';

import type { IpcRouter } from '../ipc-router';

const identifier = z.uuid();
const identifierPayload = z.object({ id: identifier });

/**
 * A PIN is 4–6 digits.
 *
 * This duplicates `Pin`'s rule deliberately and narrowly: rejecting a
 * malformed PIN at the boundary means the plaintext never travels further into
 * the process than it must. `Pin.create` still runs in the service — this is a
 * gate, not a replacement.
 */
const pin = z.string().regex(/^[0-9]{4,6}$/);

const createUserSchema = z.object({
  roleId: identifier,
  employeeCode: z.string().trim().min(1).max(20),
  fullName: z.string().trim().min(1).max(120),
  displayName: z.string().trim().max(60).nullable().optional(),
  pin,
});

const updateUserSchema = z.object({
  id: identifier,
  roleId: identifier,
  employeeCode: z.string().trim().min(1).max(20),
  fullName: z.string().trim().min(1).max(120),
  displayName: z.string().trim().max(60).nullable(),
  isActive: z.boolean(),
});

const resetPinSchema = z.object({ id: identifier, pin });

export interface UserHandlerDependencies {
  readonly userService: UserService;
  readonly roleService: RoleService;
}

/**
 * Staff management.
 *
 * Two absences are deliberate. There is no `soft-delete` channel — the
 * approved UI plan specifies a deactivate action and no delete, so that
 * service method stays main-process only. And `reset-pin` resolves to
 * `undefined`: a PIN, hashed or otherwise, must never travel back across the
 * bridge.
 *
 * Note for a future stage: none of these channels is permission-gated, because
 * the application has no sign-in yet. The audit (§4.2) records this; the router
 * is where such a check belongs when authentication lands.
 */
export function registerUserHandlers(
  router: IpcRouter,
  dependencies: UserHandlerDependencies,
): void {
  // Returns active *and* deactivated staff; soft-deleted rows stay hidden.
  router.register(IPC_CHANNELS.USER_LIST, z.undefined(), () => dependencies.userService.list());

  router.register(IPC_CHANNELS.USER_CREATE, createUserSchema, (payload) =>
    dependencies.userService.create(payload),
  );

  router.register(IPC_CHANNELS.USER_UPDATE, updateUserSchema, (payload) =>
    dependencies.userService.update(payload),
  );

  router.register(IPC_CHANNELS.USER_ACTIVATE, identifierPayload, (payload) =>
    dependencies.userService.activate(payload.id),
  );

  // The service refuses to deactivate the last administrator; that rule is
  // enforced there, not here, because it requires reading every other user.
  router.register(IPC_CHANNELS.USER_DEACTIVATE, identifierPayload, (payload) =>
    dependencies.userService.deactivate(payload.id),
  );

  router.register(IPC_CHANNELS.USER_RESET_PIN, resetPinSchema, (payload) => {
    dependencies.userService.resetPin(payload);
    return undefined;
  });

  router.register(IPC_CHANNELS.ROLE_LIST, z.undefined(), () => dependencies.roleService.list());
}
