import { createHash } from 'node:crypto';

/**
 * One forward-only schema change.
 *
 * Migrations are TypeScript modules rather than loose `.sql` files because the
 * main process is bundled into `out/main/index.js` and packaged inside
 * `app.asar`; reading sidecar files at runtime is fragile, whereas a module is
 * bundled and type-checked.
 */
export interface Migration {
  /** Ascending, unique, never renumbered once shipped. */
  readonly version: number;
  /** Human-readable, appears in diagnostics and logs. */
  readonly name: string;
  /**
   * Statements executed OUTSIDE the transaction, before it opens.
   *
   * SQLite has no `ALTER COLUMN`, so changing a column type, tightening a
   * CHECK, or dropping a UNIQUE requires the documented 12-step table rebuild —
   * whose first step is `PRAGMA foreign_keys=OFF`, which is a silent no-op
   * while a transaction is pending. `VACUUM` likewise raises "cannot VACUUM
   * from within a transaction". Without this escape hatch the first corrective
   * migration this schema ever needs could not be written.
   */
  readonly preStatements?: readonly string[];
  /** Executed inside the migration's transaction, in order. */
  readonly statements: readonly string[];
  /** Executed OUTSIDE the transaction, after it commits. */
  readonly postStatements?: readonly string[];
  /**
   * Disable foreign keys around the transaction, for a table rebuild.
   *
   * The engine always runs `PRAGMA foreign_key_check` afterwards and aborts on
   * any row — the rebuild procedure is unsafe without that verification.
   */
  readonly foreignKeys?: 'off';
}

/**
 * Collapse insignificant whitespace so formatting cannot change the checksum.
 *
 * This repo sets `trim_trailing_whitespace = true` in `.editorconfig` with
 * `editor.formatOnSave`, and VS Code applies that textually across the whole
 * document — including inside template literals. Without normalisation, a
 * developer opening a shipped migration to fix a typo in its `name` would strip
 * trailing spaces inside the SQL and silently change its hash, which would then
 * mismatch on every till that had already applied it.
 *
 * (Prettier and esbuild were both tested and preserve string literals
 * byte-for-byte; the editor save-participant is the real hazard.)
 */
function normaliseStatement(statement: string): string {
  return statement.replace(/\s+/g, ' ').trim();
}

export function computeMigrationChecksum(migration: Migration): string {
  const parts = [
    ...(migration.preStatements ?? []),
    ...migration.statements,
    ...(migration.postStatements ?? []),
  ].map(normaliseStatement);

  return createHash('sha256').update(parts.join('\n'), 'utf8').digest('hex');
}

/** A migration already recorded in the database. */
export interface AppliedMigration {
  readonly version: number;
  readonly name: string;
  readonly checksum: string;
  readonly appliedAt: string;
  readonly appVersion: string;
  readonly durationMs: number;
}
