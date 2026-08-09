import { APP_ERROR_CODES, type RoleDto } from '@rms/shared-types';
import { AppError } from '@rms/shared-utils';

import type { Permission } from './permissions';

interface RoleState {
  readonly id: string;
  readonly code: string;
  readonly name: string;
  readonly permissions: readonly Permission[];
  /** Built-in roles cannot be deleted or have their code changed. */
  readonly isSystem: boolean;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export class Role {
  #state: RoleState;

  private constructor(state: RoleState) {
    this.#state = state;
  }

  public static create(state: RoleState): Role {
    if (state.code.trim().length === 0) {
      throw new AppError(APP_ERROR_CODES.DOMAIN_INVARIANT_VIOLATED, 'A role code is required.');
    }
    return new Role({ ...state, permissions: Object.freeze([...state.permissions]) });
  }

  public get id(): string {
    return this.#state.id;
  }
  public get code(): string {
    return this.#state.code;
  }
  public get name(): string {
    return this.#state.name;
  }
  public get permissions(): readonly Permission[] {
    return this.#state.permissions;
  }
  public get isSystem(): boolean {
    return this.#state.isSystem;
  }

  public can(permission: Permission): boolean {
    return this.#state.permissions.includes(permission);
  }

  public toDto(): RoleDto {
    return { ...this.#state };
  }
}
