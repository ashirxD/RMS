import { existsSync, mkdirSync, readdirSync, rmSync, statfsSync, statSync } from 'node:fs';
import { join } from 'node:path';

import Database from 'better-sqlite3';

import {
  APP_ERROR_CODES,
  BACKUP_REASONS,
  type BackupDto,
  type BackupListDto,
  type BackupReason,
} from '@rms/shared-types';
import { AppError, nowIso } from '@rms/shared-utils';

import { readScalarNumber } from '@/database/scalar';
import { TABLES } from '@/database/schema';
import { toDatabaseError } from '@/database/sqlite-error';
import type { Logger } from '@/electron/main/logging/logger';

import type { SqliteConnectionService } from './sqlite-connection.service';

const DEFAULT_RETENTION = 10;
const FILE_PREFIX = 'rms-';
const FILE_SUFFIX = '.db';

/**
 * Filename-safe UTC stamp with millisecond precision.
 *
 * An ISO-8601 string cannot be used: it contains `:`, which Win32 reserves as
 * the NTFS alternate-data-stream separator, so `rms-2026-08-02T11:26:31.339Z.db`
 * fails to create with "The given path's format is not supported". Since the
 * pre-migration snapshot is the entire recovery story, that would mean either
 * the app can never migrate or every till migrates unbacked.
 *
 * Milliseconds matter too: two backups in the same second would collide, and
 * `VACUUM INTO` errors if the destination already exists.
 */
function fileStamp(iso: string): string {
  return iso.replace(/[-:]/g, '').replace(/\.(\d{3})Z$/, '$1Z');
}

function buildFileName(reason: BackupReason, version: number | null, iso: string): string {
  const suffix = version === null ? reason : `${reason}-${String(version).padStart(4, '0')}`;
  return `${FILE_PREFIX}${fileStamp(iso)}-${suffix}${FILE_SUFFIX}`;
}

function parseFileName(fileName: string): { reason: BackupReason; createdAt: string } | null {
  if (!fileName.startsWith(FILE_PREFIX) || !fileName.endsWith(FILE_SUFFIX)) {
    return null;
  }
  const body = fileName.slice(FILE_PREFIX.length, -FILE_SUFFIX.length);
  const [stamp, ...rest] = body.split('-');
  if (stamp === undefined || rest.length === 0) {
    return null;
  }
  const reason = rest[0] === 'pre' ? BACKUP_REASONS.PRE_MIGRATION : (rest[0] as BackupReason);
  const match = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(\d{3})Z$/.exec(stamp);
  if (match === null) {
    return null;
  }
  // Groups 1..7 are all present when the pattern matched; `slice` keeps that
  // obvious to the compiler without seven non-null assertions.
  const [year, month, day, hour, minute, second, millisecond] = match.slice(1);
  if (millisecond === undefined) {
    return null;
  }
  return {
    reason,
    createdAt: `${year ?? ''}-${month ?? ''}-${day ?? ''}T${hour ?? ''}:${minute ?? ''}:${second ?? ''}.${millisecond}Z`,
  };
}

export interface BackupServiceDependencies {
  readonly connection: SqliteConnectionService;
  readonly logger: Logger;
  readonly backupDirectory: string;
  readonly retention?: number;
}

export interface BackupService {
  /** Create, verify, then prune. Returns the verified snapshot. */
  create(reason: BackupReason, schemaVersion?: number | null): BackupDto;
  list(): BackupListDto;
  readonly directory: string;
}

export function createBackupService(dependencies: BackupServiceDependencies): BackupService {
  const logger = dependencies.logger.child('backup');
  const retention = dependencies.retention ?? DEFAULT_RETENTION;

  function assertSpaceAvailable(): void {
    try {
      const databaseBytes = statSync(dependencies.connection.databasePath).size;
      const stats = statfsSync(dependencies.backupDirectory);
      const freeBytes = stats.bavail * stats.bsize;
      // VACUUM INTO needs roughly one database of free space; require headroom.
      if (freeBytes < databaseBytes * 2) {
        throw new AppError(
          APP_ERROR_CODES.DB_DISK_FULL,
          'There is not enough free disk space to create a backup.',
          { details: { freeBytes, databaseBytes } },
        );
      }
    } catch (error) {
      if (error instanceof AppError) {
        throw error;
      }
      // statfs is not fatal on its own — a missing free-space reading should
      // not block a backup that would otherwise succeed.
      logger.warn('Could not determine free disk space before backup', { error });
    }
  }

  /**
   * Open the copy and prove it is usable.
   *
   * An unverified copy is not a backup. Verifying also stops a corrupt database
   * quietly filling the retention window with unusable snapshots and evicting
   * the last good one.
   */
  function verify(path: string): { verified: boolean; schemaVersion: number | null } {
    let copy: Database.Database | null = null;
    try {
      copy = new Database(path, { readonly: true, fileMustExist: true });
      const check = copy.pragma('quick_check', { simple: true });
      if (check !== 'ok') {
        return { verified: false, schemaVersion: null };
      }
      const version = readScalarNumber(
        copy.prepare(`SELECT coalesce(max(version), 0) AS n FROM ${TABLES.MIGRATIONS}`).get(),
        'n',
        -1,
      );
      return { verified: true, schemaVersion: version < 0 ? null : version };
    } catch (error) {
      logger.error('Backup verification failed', { error });
      return { verified: false, schemaVersion: null };
    } finally {
      copy?.close();
    }
  }

  /**
   * Prune AFTER a new verified backup exists.
   *
   * Pruning first can delete the last good snapshot and then fail to produce a
   * replacement — on a full disk, precisely when it matters. Unverified files
   * are removed before verified ones, and a verified backup is never the one
   * evicted while unverified copies remain.
   */
  function prune(): void {
    const entries = list().backups;
    if (entries.length <= retention) {
      return;
    }
    const ordered = [...entries].sort((left, right) => {
      if (left.verified !== right.verified) {
        return left.verified ? 1 : -1;
      }
      return left.createdAt.localeCompare(right.createdAt);
    });
    for (const entry of ordered.slice(0, entries.length - retention)) {
      logger.info('Pruning old backup', { fileName: entry.fileName });
      rmSync(join(dependencies.backupDirectory, entry.fileName), { force: true });
    }
  }

  function list(): BackupListDto {
    mkdirSync(dependencies.backupDirectory, { recursive: true });
    const backups: BackupDto[] = [];

    for (const fileName of readdirSync(dependencies.backupDirectory)) {
      const parsed = parseFileName(fileName);
      if (parsed === null) {
        continue;
      }
      const path = join(dependencies.backupDirectory, fileName);
      const { verified, schemaVersion } = verify(path);
      backups.push({
        fileName,
        reason: parsed.reason,
        createdAt: parsed.createdAt,
        sizeBytes: statSync(path).size,
        verified,
        schemaVersion,
      });
    }

    backups.sort((left, right) => right.createdAt.localeCompare(left.createdAt));
    return {
      directory: dependencies.backupDirectory,
      backups,
      totalSizeBytes: backups.reduce((total, entry) => total + entry.sizeBytes, 0),
      retentionCount: retention,
    };
  }

  return {
    directory: dependencies.backupDirectory,
    list,

    create(reason: BackupReason, schemaVersion: number | null = null): BackupDto {
      mkdirSync(dependencies.backupDirectory, { recursive: true });
      assertSpaceAvailable();

      const createdAt = nowIso();
      const fileName = buildFileName(reason, schemaVersion, createdAt);
      const target = join(dependencies.backupDirectory, fileName);

      if (existsSync(target)) {
        throw new AppError(
          APP_ERROR_CODES.DB_BACKUP_FAILED,
          'A backup with that name already exists. Please retry.',
        );
      }

      try {
        /*
         * VACUUM INTO, verified as producing an integrity-clean copy that
         * includes WAL content. It cannot run inside a transaction — SQLite
         * raises "cannot VACUUM from within a transaction" — so this must
         * never be called from within `TransactionService.run`.
         */
        const escaped = target.replace(/\\/g, '/').replace(/'/g, "''");
        dependencies.connection.handle().exec(`VACUUM INTO '${escaped}'`);
      } catch (error) {
        throw toDatabaseError(error, APP_ERROR_CODES.DB_BACKUP_FAILED);
      }

      const { verified, schemaVersion: storedVersion } = verify(target);
      if (!verified) {
        rmSync(target, { force: true });
        throw new AppError(
          APP_ERROR_CODES.DB_BACKUP_FAILED,
          'The backup could not be verified and was discarded.',
        );
      }

      prune();
      logger.info('Backup created', { fileName, reason });

      return {
        fileName,
        reason,
        createdAt,
        sizeBytes: statSync(target).size,
        verified: true,
        schemaVersion: storedVersion,
      };
    },
  };
}
