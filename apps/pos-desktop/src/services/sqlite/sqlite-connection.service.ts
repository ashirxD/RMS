import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

import Database from 'better-sqlite3';

import { APP_ERROR_CODES } from '@rms/shared-types';
import { AppError } from '@rms/shared-utils';

import { toDatabaseError } from '@/database/sqlite-error';
import type { Logger } from '@/electron/main/logging/logger';

/** Matches better-sqlite3's own default; stated explicitly so it is reviewable. */
const BUSY_TIMEOUT_MS = 5000;

export interface SqliteConnectionOptions {
  readonly databasePath: string;
  readonly logger: Logger;
}

export interface SqliteConnectionService {
  /** Open and configure the connection. Idempotent. */
  open(): Database.Database;
  /** The live handle. Throws if `open()` has not run — never returns undefined. */
  handle(): Database.Database;
  isOpen(): boolean;
  /** Checkpoint the WAL and close. Idempotent and safe on a fatal path. */
  close(): void;
  readonly databasePath: string;
}

/**
 * Owns the single SQLite connection for the process lifetime.
 *
 * One connection, held open: better-sqlite3 is synchronous, so there is no
 * pooling to do, and a single handle means transactions are genuinely
 * serialised by the event loop rather than interleaved.
 */
export function createSqliteConnectionService(
  options: SqliteConnectionOptions,
): SqliteConnectionService {
  const logger = options.logger.child('sqlite');
  let database: Database.Database | null = null;

  function applyPragmas(db: Database.Database): void {
    /*
     * Order matters, and so does verifying the result.
     *
     * NEITHER of these pragmas throws when it fails to take effect:
     * `journal_mode` returns the mode actually in force, and `foreign_keys` is
     * a silent no-op in contexts that disallow it. Setting them and moving on
     * would leave the application running on assumptions that are all false —
     * WAL's non-blocking reads, the checkpoint before close, `VACUUM INTO`
     * consistency, referential integrity — with nothing to show for it.
     */
    db.pragma('foreign_keys = ON');
    const foreignKeys = db.pragma('foreign_keys', { simple: true });
    if (foreignKeys !== 1) {
      throw new AppError(
        APP_ERROR_CODES.DB_PRAGMA_REJECTED,
        'The database rejected a required setting and cannot be used safely.',
        { details: { pragma: 'foreign_keys', got: foreignKeys } },
      );
    }

    const journalMode = db.pragma('journal_mode = WAL', { simple: true });
    if (journalMode !== 'wal') {
      throw new AppError(
        APP_ERROR_CODES.DB_PRAGMA_REJECTED,
        'The data folder does not support the required database mode. It must be on a local disk, not a network drive.',
        { details: { pragma: 'journal_mode', got: journalMode } },
      );
    }

    // FULL, not NORMAL. In WAL mode NORMAL does not sync on commit, so an
    // unclean power loss — which tills genuinely suffer — can lose the last
    // transactions. A lost paid order is unacceptable; the fsync cost is not.
    db.pragma('synchronous = FULL');
    db.pragma(`busy_timeout = ${String(BUSY_TIMEOUT_MS)}`);

    logger.debug('Pragmas applied', {
      journalMode,
      synchronous: db.pragma('synchronous', { simple: true }),
      busyTimeout: db.pragma('busy_timeout', { simple: true }),
    });
  }

  return {
    databasePath: options.databasePath,

    open(): Database.Database {
      if (database?.open === true) {
        return database;
      }

      try {
        mkdirSync(dirname(options.databasePath), { recursive: true });
        // `timeout` installs the busy handler natively at open, which covers
        // the window before the pragma below is applied.
        const opened = new Database(options.databasePath, { timeout: BUSY_TIMEOUT_MS });
        applyPragmas(opened);
        database = opened;
        logger.info('Database opened');
        return opened;
      } catch (error) {
        throw toDatabaseError(error, APP_ERROR_CODES.DB_OPEN_FAILED);
      }
    },

    handle(): Database.Database {
      if (database?.open !== true) {
        throw new AppError(
          APP_ERROR_CODES.DB_OPEN_FAILED,
          'The local database is not available. Restart the application.',
        );
      }
      return database;
    },

    isOpen(): boolean {
      return database?.open === true;
    },

    close(): void {
      if (database?.open !== true) {
        return;
      }
      try {
        // TRUNCATE folds the WAL back into the main file and removes it, so a
        // support engineer copying rms.db gets a complete database and no
        // stray -wal/-shm holding a Windows file lock.
        database.pragma('wal_checkpoint(TRUNCATE)');
        database.close();
        logger.info('Database closed and checkpointed');
      } catch (error) {
        // Never rethrow from a shutdown path; a failure to close cleanly must
        // not mask the error that caused the shutdown.
        logger.error('Failed to close the database cleanly', { error });
      } finally {
        database = null;
      }
    },
  };
}
