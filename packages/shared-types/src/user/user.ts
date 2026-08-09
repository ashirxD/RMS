/**
 * A member of staff, as exposed outside the domain.
 *
 * Deliberately excludes PIN hash/salt — Sprint 2's `User` domain model never
 * loads credential material in the first place, so there is nothing here to
 * accidentally leak.
 */
export interface UserDto {
  readonly id: string;
  readonly roleId: string;
  readonly employeeCode: string;
  readonly fullName: string;
  readonly displayName: string | null;
  readonly isActive: boolean;
  readonly lastLoginAt: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

/**
 * A role, as exposed outside the domain (read-only this sprint).
 *
 * `permissions` is `readonly string[]`, not the domain `Permission` union: this
 * package must stay free of domain imports, and the union's members are already
 * carried verbatim in the strings.
 */
export interface RoleDto {
  readonly id: string;
  readonly code: string;
  readonly name: string;
  readonly permissions: readonly string[];
  readonly isSystem: boolean;
  readonly createdAt: string;
  readonly updatedAt: string;
}

/**
 * The plaintext PIN travels in on create/reset and is hashed by the service
 * before it ever reaches a repository — it is never stored, logged, or returned.
 */
export interface CreateUserInput {
  readonly roleId: string;
  readonly employeeCode: string;
  readonly fullName: string;
  readonly displayName?: string | null | undefined;
  readonly pin: string;
}

export interface UpdateUserInput {
  readonly id: string;
  readonly roleId: string;
  readonly employeeCode: string;
  readonly fullName: string;
  readonly displayName: string | null;
  readonly isActive: boolean;
}

export interface ResetUserPinInput {
  readonly id: string;
  readonly pin: string;
}
