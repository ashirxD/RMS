import type {
  CreateUserInput,
  ResetUserPinInput,
  UpdateUserInput,
  UserDto,
} from '@rms/shared-types';

import { getBridge, unwrapIpcResult } from '@/ipc/renderer/ipc-client';

/**
 * Renderer-side facade for staff management.
 *
 * This is *administration*, not authentication. There is no sign-in here and
 * no session: a PIN travels one way, on create and on reset, and is hashed by
 * the main-process service before it reaches a repository.
 *
 * There is deliberately no `delete`. A cashier who leaves is deactivated so
 * their historical orders still resolve to a name; `activate` is the
 * counterpart that keeps a deactivated account recoverable.
 */
export interface UserClient {
  /** Active *and* deactivated staff. Soft-deleted accounts are never returned. */
  list(): Promise<readonly UserDto[]>;
  create(input: CreateUserInput): Promise<UserDto>;
  update(input: UpdateUserInput): Promise<UserDto>;
  activate(id: string): Promise<UserDto>;
  deactivate(id: string): Promise<UserDto>;
  /** Resolves on success. A PIN, hashed or not, never travels back to the UI. */
  resetPin(input: ResetUserPinInput): Promise<void>;
}

export function createUserClient(): UserClient {
  return {
    async list(): Promise<readonly UserDto[]> {
      return unwrapIpcResult(await getBridge().user.list());
    },
    async create(input: CreateUserInput): Promise<UserDto> {
      return unwrapIpcResult(await getBridge().user.create(input));
    },
    async update(input: UpdateUserInput): Promise<UserDto> {
      return unwrapIpcResult(await getBridge().user.update(input));
    },
    async activate(id: string): Promise<UserDto> {
      return unwrapIpcResult(await getBridge().user.activate({ id }));
    },
    async deactivate(id: string): Promise<UserDto> {
      return unwrapIpcResult(await getBridge().user.deactivate({ id }));
    },
    async resetPin(input: ResetUserPinInput): Promise<void> {
      // The channel responds with no value; unwrapping is what converts a
      // failure envelope into a throw, so it is called for that alone.
      unwrapIpcResult(await getBridge().user.resetPin(input));
    },
  };
}
