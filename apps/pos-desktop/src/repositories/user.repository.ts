import type { UserDto } from '@rms/shared-types';

import type { Permission } from '@/domain/user/permissions';
import type { Role } from '@/domain/user/role';
import type { User } from '@/domain/user/user';

export interface RoleRecord {
  readonly id: string;
  readonly code: string;
  readonly name: string;
  readonly permissions: readonly Permission[];
  readonly isSystem: boolean;
  readonly createdAt: string;
  readonly updatedAt: string;
}

/** A PIN as stored. Never loaded into a domain model. */
export interface StoredCredential {
  readonly userId: string;
  readonly pinHash: string;
  readonly pinSalt: string;
}

export interface RoleRepository {
  findAll(): readonly Role[];
  findById(id: string): Role | null;
  findByCode(code: string): Role | null;
  insert(record: RoleRecord): void;
}

/**
 * `insert`/`update` take `UserDto` (Stage 2), not a separate `*Record` —
 * `Role` has no DTO yet (role management stays read-only this sprint), so
 * `RoleRecord` remains for now; `User` does, so its equivalent is retired
 * the same way `MenuItemRepository` was never given a `MenuItemRecord`.
 */
export interface UserRepository {
  findAllActive(): readonly User[];
  findById(id: string): User | null;
  findByEmployeeCode(employeeCode: string): User | null;
  /**
   * Read a stored PIN. Separate from `findByEmployeeCode` so a credential is
   * only ever loaded at the moment it is verified, rather than riding along on
   * an object that later gets logged or mapped to a DTO.
   */
  findCredential(userId: string): StoredCredential | null;
  insert(record: UserDto, credential: Omit<StoredCredential, 'userId'>): void;
  update(record: UserDto): void;
  /**
   * Kept apart from `update`, mirroring `findCredential`'s separation — a PIN
   * reset is a distinct, narrower operation from an ordinary profile edit.
   */
  updateCredential(
    userId: string,
    credential: Omit<StoredCredential, 'userId'>,
    updatedAt: string,
  ): void;
  softDelete(id: string, deletedAt: string): void;
  recordLogin(userId: string, at: string): void;
  count(): number;
}
