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

export interface UserRecord {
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

/** A PIN as stored. Never loaded into a domain model. */
export interface StoredCredential {
  readonly userId: string;
  readonly pinHash: string;
  readonly pinSalt: string;
}

export interface RoleRepository {
  findAll(): readonly Role[];
  findByCode(code: string): Role | null;
  insert(record: RoleRecord): void;
}

export interface UserRepository {
  findAllActive(): readonly User[];
  findByEmployeeCode(employeeCode: string): User | null;
  /**
   * Read a stored PIN. Separate from `findByEmployeeCode` so a credential is
   * only ever loaded at the moment it is verified, rather than riding along on
   * an object that later gets logged or mapped to a DTO.
   */
  findCredential(userId: string): StoredCredential | null;
  insert(record: UserRecord, credential: Omit<StoredCredential, 'userId'>): void;
  recordLogin(userId: string, at: string): void;
  count(): number;
}
