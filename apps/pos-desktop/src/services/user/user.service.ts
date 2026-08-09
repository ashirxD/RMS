import {
  APP_ERROR_CODES,
  type CreateUserInput,
  type ResetUserPinInput,
  type UpdateUserInput,
  type UserDto,
} from '@rms/shared-types';
import { AppError, createId, nowIso } from '@rms/shared-utils';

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
  /** Active, non-deleted staff, in display order. */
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

  return {
    list(): readonly UserDto[] {
      return dependencies.users.findAllActive().map((user) => user.toDto());
    },

    get(id: string): UserDto {
      return requireUser(id).toDto();
    },

    create(input: CreateUserInput): UserDto {
      // Validate the PIN format before it is ever hashed or stored, and confirm
      // the role exists — both are application checks the domain cannot make.
      const pin = Pin.create(input.pin);
      assertRoleExists(input.roleId);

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
      assertRoleExists(input.roleId);
      return dependencies.transactions.run(() => {
        const existing = requireUser(input.id);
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
        const next = requireUser(id).deactivate(nowIso());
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
        requireUser(id);
        dependencies.users.softDelete(id, nowIso());
      });
      logger.info('User soft-deleted', { id });
    },
  };
}
