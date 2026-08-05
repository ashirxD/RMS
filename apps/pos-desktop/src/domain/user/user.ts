import { APP_ERROR_CODES } from '@rms/shared-types';
import { AppError } from '@rms/shared-utils';

import type { Permission } from './permissions';
import type { Role } from './role';

interface UserState {
  readonly id: string;
  readonly roleId: string;
  readonly employeeCode: string;
  readonly fullName: string;
  /** The name shown on screen. `null` falls back to `fullName` at display time. */
  readonly displayName: string | null;
  readonly isActive: boolean;
  readonly lastLoginAt: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

/**
 * A member of staff.
 *
 * Note what is absent: the PIN hash and salt are never loaded into the domain
 * model. They are read only inside the authentication service at the moment of
 * verification, so a credential cannot leak by being carried around on an
 * object that later gets logged or mapped to a DTO.
 */
export class User {
  #state: UserState;

  private constructor(state: UserState) {
    this.#state = state;
  }

  public static create(state: UserState): User {
    if (state.employeeCode.trim().length === 0) {
      throw new AppError(
        APP_ERROR_CODES.DOMAIN_INVARIANT_VIOLATED,
        'An employee code is required.',
      );
    }
    if (state.fullName.trim().length === 0) {
      throw new AppError(APP_ERROR_CODES.DOMAIN_INVARIANT_VIOLATED, 'A full name is required.');
    }
    return new User(state);
  }

  public get id(): string {
    return this.#state.id;
  }
  public get roleId(): string {
    return this.#state.roleId;
  }
  public get employeeCode(): string {
    return this.#state.employeeCode;
  }
  public get fullName(): string {
    return this.#state.fullName;
  }
  public get displayName(): string | null {
    return this.#state.displayName;
  }
  public get isActive(): boolean {
    return this.#state.isActive;
  }
  public get lastLoginAt(): string | null {
    return this.#state.lastLoginAt;
  }

  public can(role: Role, permission: Permission): boolean {
    return this.#state.isActive && role.id === this.#state.roleId && role.can(permission);
  }
}
