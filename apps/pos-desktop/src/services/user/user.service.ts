import {
  APP_ERROR_CODES,
  type CreateUserInput,
  type ResetUserPinInput,
  type UpdateUserInput,
  type UserDto,
} from '@rms/shared-types';
import { AppError, createId, nowIso } from '@rms/shared-utils';

import { PERMISSIONS } from '@/domain/user/permissions';
import { Pin } from '@/domain/user/pin';
import { User } from '@/domain/user/user';
import type { PinHasher } from '@/electron/main/security/pin-hasher';
import type { Logger } from '@/electron/main/logging/logger';
import type { RoleRepository, UserRepository } from '@/repositories/user.repository';

import type { TransactionService } from '../sqlite/transaction.service';

export interface UserServiceDependencies {
  readonly users: UserRepository;
  readonly roles: RoleRepository;
  /**
   * Injected as an interface (type-only import): the concrete `createPinHasher`
   * is chosen at the composition root, so this service never imports a value
   * from `electron/main`, and a test can supply a fast fake.
   */
  readonly pinHasher: PinHasher;
  readonly transactions: TransactionService;
  readonly logger: Logger;
}

export interface UserService {
  /**
   * Every member of staff the management screen should show — active *and*
   * deactivated, in display order. Soft-deleted accounts stay hidden.
   *
   * Deliberately not active-only: a deactivated account that vanished from
   * this list could never be found again to reactivate.
   */
  list(): readonly UserDto[];
  get(id: string): UserDto;
  create(input: CreateUserInput): UserDto;
  update(input: UpdateUserInput): UserDto;
  activate(id: string): UserDto;
  deactivate(id: string): UserDto;
  /** Reset a staff PIN. The plaintext is format-checked, hashed, and discarded. */
  resetPin(input: ResetUserPinInput): void;
  /** Soft delete — sets `deleted_at`. Historical orders must still resolve to a name. */
  softDelete(id: string): void;
}

export function createUserService(dependencies: UserServiceDependencies): UserService {
  const logger = dependencies.logger.child('user');

  function requireUser(id: string): User {
    const user = dependencies.users.findById(id);
    if (user === null) {
      throw new AppError(APP_ERROR_CODES.USER_NOT_FOUND, 'That staff account no longer exists.');
    }
    return user;
  }

  function assertRoleExists(roleId: string): void {
    if (dependencies.roles.findById(roleId) === null) {
      throw new AppError(APP_ERROR_CODES.ROLE_NOT_FOUND, 'That role no longer exists.');
    }
  }

  function assertEmployeeCodeFree(employeeCode: string, exceptId: string | null): void {
    const holder = dependencies.users.findByEmployeeCode(employeeCode);
    if (holder !== null && holder.id !== exceptId) {
      throw new AppError(
        APP_ERROR_CODES.USER_EMPLOYEE_CODE_TAKEN,
        'That employee code is already in use.',
      );
    }
  }

  /**
   * Roles that make their holder an administrator.
   *
   * Keyed on `user:manage` specifically, out of the thirteen existing
   * permissions, because it is the only one whose loss is *unrecoverable*:
   * without an active holder nobody can create a user, change a role, or
   * reactivate an account, so the restaurant can never grant it back. Losing
   * `settings:manage` is bad; losing this locks the owner out of their own
   * till permanently.
   */
  function administrativeRoleIds(): ReadonlySet<string> {
    const ids = new Set<string>();
    for (const role of dependencies.roles.findAll()) {
      if (role.can(PERMISSIONS.USER_MANAGE)) {
        ids.add(role.id);
      }
    }
    return ids;
  }

  /**
   * Refuse a change that would leave the till with no usable administrator.
   *
   * `next` is the state the target would end up in, or `null` when the account
   * is being removed outright. Every path that can strip a user of
   * administrative reach — deactivate, soft delete, and an `update` that
   * deactivates or reassigns the role — routes through here, so the protection
   * cannot be side-stepped by choosing a different method.
   *
   * Lives in the service, not the domain: answering it requires reading every
   * other user and role, which a single `User` cannot do.
   */
  function assertAdministratorRemains(
    target: User,
    next: { readonly roleId: string; readonly isActive: boolean } | null,
  ): void {
    const adminRoleIds = administrativeRoleIds();

    // Only a currently-usable administrator can be the last one. A cashier, or
    // an already-inactive admin, cannot reduce the count by leaving.
    if (!target.isActive || !adminRoleIds.has(target.roleId)) {
      return;
    }
    // Still an administrator afterwards? Then nothing was lost.
    if (next !== null && next.isActive && adminRoleIds.has(next.roleId)) {
      return;
    }
    const anotherAdminRemains = dependencies.users
      .findAllActive()
      .some((user) => user.id !== target.id && adminRoleIds.has(user.roleId));

    if (!anotherAdminRemains) {
      throw new AppError(
        APP_ERROR_CODES.USER_INVALID,
        'This is the only administrator account. Give another member of staff an administrator role first.',
      );
    }
  }

  return {
    list(): readonly UserDto[] {
      return dependencies.users.findAll().map((user) => user.toDto());
    },

    get(id: string): UserDto {
      return requireUser(id).toDto();
    },

    create(input: CreateUserInput): UserDto {
      // Format-check the PIN before it is ever hashed or stored. The role's
      // *existence* is checked inside the transaction below, alongside the
      // employee-code check, matching `assertTaxExists` in MenuService.
      const pin = Pin.create(input.pin);

      const now = nowIso();
      const user = User.create({
        id: createId(),
        roleId: input.roleId,
        employeeCode: input.employeeCode.trim(),
        fullName: input.fullName.trim(),
        displayName: input.displayName ?? null,
        isActive: true,
        lastLoginAt: null,
        createdAt: now,
        updatedAt: now,
      });

      // Hashed outside the transaction — scrypt is deliberately slow, and it
      // needs no database access, so it must not hold the write lock open.
      const credential = dependencies.pinHasher.hash(pin.value);

      dependencies.transactions.run(() => {
        assertRoleExists(user.roleId);
        assertEmployeeCodeFree(user.employeeCode, null);
        dependencies.users.insert(user.toDto(), {
          pinHash: credential.hash,
          pinSalt: credential.salt,
        });
      });

      logger.info('User created', { id: user.id });
      return user.toDto();
    },

    update(input: UpdateUserInput): UserDto {
      return dependencies.transactions.run(() => {
        const existing = requireUser(input.id);
        assertRoleExists(input.roleId);
        // An update can strip the last administrator two ways: by deactivating
        // them, or by moving them to a role without `user:manage`.
        assertAdministratorRemains(existing, {
          roleId: input.roleId,
          isActive: input.isActive,
        });
        const employeeCode = input.employeeCode.trim();
        assertEmployeeCodeFree(employeeCode, existing.id);
        // PIN material is deliberately untouched here — resetPin() owns it.
        const next = User.create({
          ...existing.toDto(),
          roleId: input.roleId,
          employeeCode,
          fullName: input.fullName.trim(),
          displayName: input.displayName,
          isActive: input.isActive,
          updatedAt: nowIso(),
        });
        dependencies.users.update(next.toDto());
        return next.toDto();
      });
    },

    activate(id: string): UserDto {
      return dependencies.transactions.run(() => {
        const next = requireUser(id).activate(nowIso());
        dependencies.users.update(next.toDto());
        return next.toDto();
      });
    },

    deactivate(id: string): UserDto {
      return dependencies.transactions.run(() => {
        const existing = requireUser(id);
        assertAdministratorRemains(existing, { roleId: existing.roleId, isActive: false });
        const next = existing.deactivate(nowIso());
        dependencies.users.update(next.toDto());
        return next.toDto();
      });
    },

    resetPin(input: ResetUserPinInput): void {
      const pin = Pin.create(input.pin);
      const credential = dependencies.pinHasher.hash(pin.value);
      dependencies.transactions.run(() => {
        requireUser(input.id);
        dependencies.users.updateCredential(
          input.id,
          { pinHash: credential.hash, pinSalt: credential.salt },
          nowIso(),
        );
      });
      logger.info('User PIN reset', { id: input.id });
    },

    softDelete(id: string): void {
      dependencies.transactions.run(() => {
        const existing = requireUser(id);
        // `null` — the account is leaving entirely, so it cannot remain the
        // administrator that keeps the restaurant reachable.
        assertAdministratorRemains(existing, null);
        dependencies.users.softDelete(id, nowIso());
      });
      logger.info('User soft-deleted', { id });
    },
  };
}
