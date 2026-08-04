import { toDatabaseError } from '@/database/sqlite-error';
import type { SqliteConnectionService } from './sqlite-connection.service';

/**
 * Rejects a callback that returns a promise, at compile time.
 *
 * This is the type that makes the whole data layer safe. Sprint 1 holds ONE
 * connection and registers `async` IPC handlers with no serialisation, so if a
 * transaction callback could `await`, this happens:
 *
 *   1. Handler A opens a transaction and awaits.
 *   2. The event loop runs handler B, whose INSERT executes on the same
 *      connection, inside A's open transaction. B reports success to the UI.
 *   3. A fails and rolls back — erasing B's committed write.
 *
 * better-sqlite3 refuses a promise-returning function at runtime for the same
 * reason; this makes the refusal visible in the editor instead.
 */
type Synchronous<T> = T extends Promise<unknown> ? never : T;

export interface TransactionService {
  /**
   * Run `work` inside a single transaction, committing on return and rolling
   * back on throw. Nested calls join the outer transaction via a SAVEPOINT.
   */
  run<T>(work: () => Synchronous<T>): T;
}

export function createTransactionService(connection: SqliteConnectionService): TransactionService {
  return {
    run<T>(work: () => Synchronous<T>): T {
      const db = connection.handle();
      /*
       * `.immediate()`, never the default.
       *
       * `db.transaction(fn)` issues a bare BEGIN — i.e. DEFERRED. A deferred
       * transaction takes its read snapshot on the first SELECT and only tries
       * to upgrade to a write lock on the first mutation; if another connection
       * committed in between, SQLite returns SQLITE_BUSY_SNAPSHOT *immediately*
       * and the busy handler is never invoked, so `busy_timeout` does not
       * apply. Read-then-write composition across repositories is exactly that
       * shape. BEGIN IMMEDIATE takes the write lock up front and does honour
       * the timeout.
       */
      const transaction = db.transaction(work);
      try {
        return transaction.immediate();
      } catch (error) {
        throw toDatabaseError(error);
      }
    },
  };
}
