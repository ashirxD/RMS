import type { Database, Statement } from 'better-sqlite3';

/**
 * Memoised prepared statements, keyed by connection then by SQL text.
 *
 * `db.prepare()` compiles the statement each time it is called, which is wasted
 * work on paths that run per row. A `WeakMap` on the connection means the cache
 * is discarded automatically when the connection is replaced (after a restore,
 * for instance) rather than holding statements that belong to a closed handle.
 *
 * Preparation is lazy for an ordering reason: repositories are constructed in
 * the composition root *before* migrations have run, so no statement can be
 * compiled at construction time — the tables do not exist yet.
 */
const caches = new WeakMap<Database, Map<string, Statement>>();

export function prepared(db: Database, sql: string): Statement {
  let cache = caches.get(db);
  if (cache === undefined) {
    cache = new Map<string, Statement>();
    caches.set(db, cache);
  }

  let statement = cache.get(sql);
  if (statement === undefined) {
    statement = db.prepare(sql);
    cache.set(sql, statement);
  }
  return statement;
}

/** Supplies the live connection. Implemented by `SqliteConnectionService`. */
export type DatabaseAccessor = () => Database;
