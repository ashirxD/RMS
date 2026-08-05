import type { Role } from '@/domain/user/role';
import type { User } from '@/domain/user/user';
import type {
  RoleRecord,
  RoleRepository,
  StoredCredential,
  UserRecord,
  UserRepository,
} from '@/repositories/user.repository';

import { toRole, toSqliteBoolean, toUser } from '../mappers';
import {
  parseRow,
  parseRows,
  roleRowSchema,
  userCredentialRowSchema,
  userRowSchema,
} from '../rows';
import { readScalarNumber } from '../scalar';
import { TABLES } from '../schema';
import { prepared, type DatabaseAccessor } from '../statement-cache';

const ROLE_COLUMNS = `id, code, name, permissions, is_system, created_at, updated_at`;

// pin_hash and pin_salt are deliberately absent: a credential is loaded only by
// findCredential, at the moment it is verified, so it never rides along on an
// object that later gets logged or mapped to a DTO.
const USER_COLUMNS = `id, role_id, employee_code, full_name, is_active, last_login_at,
  created_at, updated_at, deleted_at, display_name`;

export function createRoleSqliteRepository(getDb: DatabaseAccessor): RoleRepository {
  return {
    findAll(): readonly Role[] {
      const rows = prepared(
        getDb(),
        `SELECT ${ROLE_COLUMNS} FROM ${TABLES.ROLES} ORDER BY code`,
      ).all();
      return parseRows(roleRowSchema, rows, TABLES.ROLES).map(toRole);
    },

    findByCode(code: string): Role | null {
      const row = prepared(
        getDb(),
        `SELECT ${ROLE_COLUMNS} FROM ${TABLES.ROLES} WHERE code = ?`,
      ).get(code);
      return row === undefined ? null : toRole(parseRow(roleRowSchema, row, TABLES.ROLES));
    },

    insert(record: RoleRecord): void {
      prepared(
        getDb(),
        `INSERT INTO ${TABLES.ROLES} (id, code, name, permissions, is_system, created_at, updated_at)
         VALUES (@id, @code, @name, @permissions, @isSystem, @createdAt, @updatedAt)`,
      ).run({
        id: record.id,
        code: record.code,
        name: record.name,
        permissions: JSON.stringify(record.permissions),
        isSystem: toSqliteBoolean(record.isSystem),
        createdAt: record.createdAt,
        updatedAt: record.updatedAt,
      });
    },
  };
}

export function createUserSqliteRepository(getDb: DatabaseAccessor): UserRepository {
  return {
    findAllActive(): readonly User[] {
      const rows = prepared(
        getDb(),
        `SELECT ${USER_COLUMNS} FROM ${TABLES.USERS}
          WHERE deleted_at IS NULL AND is_active = 1 ORDER BY full_name`,
      ).all();
      return parseRows(userRowSchema, rows, TABLES.USERS).map(toUser);
    },

    findByEmployeeCode(employeeCode: string): User | null {
      const row = prepared(
        getDb(),
        `SELECT ${USER_COLUMNS} FROM ${TABLES.USERS}
          WHERE employee_code = ? AND deleted_at IS NULL`,
      ).get(employeeCode);
      return row === undefined ? null : toUser(parseRow(userRowSchema, row, TABLES.USERS));
    },

    findCredential(userId: string): StoredCredential | null {
      const row = prepared(
        getDb(),
        `SELECT id, pin_hash, pin_salt FROM ${TABLES.USERS}
          WHERE id = ? AND deleted_at IS NULL`,
      ).get(userId);
      if (row === undefined) {
        return null;
      }
      const parsed = parseRow(userCredentialRowSchema, row, TABLES.USERS);
      return { userId: parsed.id, pinHash: parsed.pin_hash, pinSalt: parsed.pin_salt };
    },

    insert(record: UserRecord, credential: Omit<StoredCredential, 'userId'>): void {
      prepared(
        getDb(),
        `INSERT INTO ${TABLES.USERS}
           (id, role_id, employee_code, full_name, pin_hash, pin_salt, is_active,
            last_login_at, created_at, updated_at, display_name)
         VALUES (@id, @roleId, @employeeCode, @fullName, @pinHash, @pinSalt, @isActive,
                 @lastLoginAt, @createdAt, @updatedAt, @displayName)`,
      ).run({
        id: record.id,
        roleId: record.roleId,
        employeeCode: record.employeeCode,
        fullName: record.fullName,
        pinHash: credential.pinHash,
        pinSalt: credential.pinSalt,
        isActive: toSqliteBoolean(record.isActive),
        lastLoginAt: record.lastLoginAt,
        createdAt: record.createdAt,
        updatedAt: record.updatedAt,
        displayName: record.displayName,
      });
    },

    recordLogin(userId: string, at: string): void {
      prepared(
        getDb(),
        `UPDATE ${TABLES.USERS} SET last_login_at = ?, updated_at = ? WHERE id = ?`,
      ).run(at, at, userId);
    },

    count(): number {
      const row = prepared(
        getDb(),
        `SELECT count(*) AS n FROM ${TABLES.USERS} WHERE deleted_at IS NULL`,
      ).get();
      return readScalarNumber(row);
    },
  };
}
