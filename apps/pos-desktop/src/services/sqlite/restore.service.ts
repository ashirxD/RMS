import { copyFileSync, existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';

import Database from 'better-sqlite3';

import { APP_ERROR_CODES } from '@rms/shared-types';
import { AppError } from '@rms/shared-utils';

import type { Logger } from '@/electron/main/logging/logger';

import type { SqliteConnectionService } from './sqlite-connection.service';

export interface RestoreServiceDependencies {
  readonly connection: SqliteConnectionService;
  readonly logger: Logger;
  readonly backupDirectory: string;
}

export interface RestoreService {
  /**
   * Replace the live database with a backup.
   *
   * The connection is closed first and NOT reopened — the caller is expected to
   * restart the application, because every prepared statement, cached handle
   * and loaded settings snapshot in the process refers to the old file.
   */
  restore(fileName: string): void;
}

/**
 * Putting a snapshot back.
 *
 * A backup with no implemented restore is not a recovery path, and forward-only
 * migrations mean this is the *only* way out of a failed upgrade.
 */
export function createRestoreService(dependencies: RestoreServiceDependencies): RestoreService {
  const logger = dependencies.logger.child('restore');

  return {
    restore(fileName: string): void {
      // Reject anything that is not a plain file name; a path separator here
      // would let a caller read from outside the backup directory.
      if (fileName.includes('/') || fileName.includes('\\') || fileName.includes('..')) {
        throw new AppError(APP_ERROR_CODES.DB_RESTORE_FAILED, 'That backup name is not valid.');
      }

      const source = join(dependencies.backupDirectory, fileName);
      if (!existsSync(source)) {
        throw new AppError(APP_ERROR_CODES.DB_RESTORE_FAILED, 'That backup no longer exists.');
      }

      // Prove the snapshot is usable BEFORE destroying the current file.
      let candidate: Database.Database | null = null;
      try {
        candidate = new Database(source, { readonly: true, fileMustExist: true });
        if (candidate.pragma('quick_check', { simple: true }) !== 'ok') {
          throw new AppError(
            APP_ERROR_CODES.DB_RESTORE_FAILED,
            'That backup is damaged and cannot be restored.',
          );
        }
      } finally {
        candidate?.close();
      }

      dependencies.connection.close();

      const target = dependencies.connection.databasePath;
      /*
       * Delete the sidecars first.
       *
       * If a stale `-wal` survives, SQLite replays it onto the restored file on
       * next open and corrupts the very snapshot being recovered. This is the
       * single most important line in the restore path.
       */
      rmSync(`${target}-wal`, { force: true });
      rmSync(`${target}-shm`, { force: true });
      copyFileSync(source, target);

      logger.info('Database restored from backup; a restart is required', { fileName });
    },
  };
}
