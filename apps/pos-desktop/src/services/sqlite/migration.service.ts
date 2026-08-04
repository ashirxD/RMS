import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';

import type { Database } from 'better-sqlite3';

import { APP_ERROR_CODES } from '@rms/shared-types';
import { AppError, nowIso } from '@rms/shared-utils';

import {
  computeMigrationChecksum,
  EXPECTED_SCHEMA_VERSION,
  findDuplicateVersions,
  MIGRATIONS,
  type Migration,
} from '@/database/migrations';
import { appliedMigrationRowSchema, parseRows, type AppliedMigrationRow } from '@/database/rows';
import { readColumnTexts, readScalarNumber, readScalarString } from '@/database/scalar';
import { TABLES } from '@/database/schema';
import { toDatabaseError } from '@/database/sqlite-error';
import type { Logger } from '@/electron/main/logging/logger';

import type { SqliteConnectionService } from './sqlite-connection.service';

/** Columns the bookkeeping table must have, with the DEFAULT an ADD COLUMN needs. */
const MIGRATION_COLUMNS: readonly { readonly name: string; readonly definition: string }[] = [
  { name: 'app_version', definition: "TEXT NOT NULL DEFAULT ''" },
  { name: 'duration_ms', definition: 'INTEGER NOT NULL DEFAULT 0' },
];

interface MigrationAttemptMarker {
  readonly version: number;
  readonly name: string;
  readonly startedAt: string;
  readonly appVersion: string;
  readonly backupPath: string | null;
}

export interface MigrationOutcome {
  readonly applied: readonly number[];
  readonly schemaVersion: number;
  /** Applied migrations whose shipped source no longer hashes to the record. */
  readonly checksumMismatches: readonly number[];
}

export interface MigrationServiceDependencies {
  readonly connection: SqliteConnectionService;
  readonly logger: Logger;
  readonly appVersion: string;
  readonly markerPath: string;
  /**
   * Produces a verified pre-migration snapshot and returns its path.
   *
   * Migration is gated on this succeeding: a forward-only engine with no
   * snapshot has no recovery path at all.
   */
  readonly createPreMigrationBackup: (highestPendingVersion: number) => string;
}

export interface MigrationService {
  /** Apply every pending migration. Returns what happened. */
  migrate(): MigrationOutcome;
  listApplied(): readonly AppliedMigrationRow[];
  /** Versions whose recorded checksum differs from the shipped source. */
  findChecksumMismatches(): readonly number[];
}

export function createMigrationService(
  dependencies: MigrationServiceDependencies,
): MigrationService {
  const logger = dependencies.logger.child('migrations');

  function readApplied(db: Database): readonly AppliedMigrationRow[] {
    const rows = db
      .prepare(
        `SELECT version, name, checksum, applied_at, app_version, duration_ms
           FROM ${TABLES.MIGRATIONS} ORDER BY version`,
      )
      .all();
    return parseRows(appliedMigrationRowSchema, rows, TABLES.MIGRATIONS);
  }

  /**
   * Guard against an older build opening a newer database.
   *
   * Runs before the bookkeeping table is touched and before any migration, so
   * a downgrade cannot mutate a schema it does not understand.
   */
  function assertNotDowngrade(db: Database): void {
    const tableExists =
      readScalarNumber(
        db
          .prepare(`SELECT count(*) AS n FROM sqlite_master WHERE type='table' AND name=?`)
          .get(TABLES.MIGRATIONS),
      ) > 0;
    if (!tableExists) {
      return;
    }

    const row = db.prepare(`SELECT coalesce(max(version), 0) AS n FROM ${TABLES.MIGRATIONS}`).get();
    const databaseVersion = readScalarNumber(row);
    if (databaseVersion <= EXPECTED_SCHEMA_VERSION) {
      return;
    }

    // Name the build that wrote it. "Schema version 9 is newer than 7" is not
    // something a restaurant can act on; a version number they can install is.
    const writerRow = db
      .prepare(`SELECT app_version FROM ${TABLES.MIGRATIONS} ORDER BY version DESC LIMIT 1`)
      .get();
    const writer = readScalarString(writerRow, 'app_version') ?? 'a newer release';

    throw new AppError(
      APP_ERROR_CODES.DB_SCHEMA_VERSION_UNSUPPORTED,
      `This data was created by Restaurant RMS ${writer}. Install version ${writer} or newer to continue.`,
      { details: { databaseVersion, supportedVersion: EXPECTED_SCHEMA_VERSION } },
    );
  }

  /**
   * Create or widen the bookkeeping table.
   *
   * It is created outside the migration system, so `IF NOT EXISTS` is a no-op
   * on every database that already has it — meaning a newly-added column would
   * exist on fresh installs and be missing on upgrades, and the migrator's own
   * INSERT would then fail on a perfectly healthy database. Probing and adding
   * makes the meta-table evolvable.
   */
  function bootstrapMigrationsTable(db: Database): void {
    db.exec(
      `CREATE TABLE IF NOT EXISTS ${TABLES.MIGRATIONS} (
         version     INTEGER NOT NULL PRIMARY KEY,
         name        TEXT    NOT NULL,
         checksum    TEXT    NOT NULL,
         applied_at  TEXT    NOT NULL,
         app_version TEXT    NOT NULL DEFAULT '',
         duration_ms INTEGER NOT NULL DEFAULT 0
       ) STRICT`,
    );

    const present = new Set(
      readColumnTexts(
        db.prepare(`SELECT name FROM pragma_table_info(?)`).all(TABLES.MIGRATIONS),
        'name',
      ),
    );

    for (const column of MIGRATION_COLUMNS) {
      if (!present.has(column.name)) {
        logger.info('Widening the migrations table', { column: column.name });
        db.exec(`ALTER TABLE ${TABLES.MIGRATIONS} ADD COLUMN ${column.name} ${column.definition}`);
      }
    }
  }

  function readMarker(): MigrationAttemptMarker | null {
    if (!existsSync(dependencies.markerPath)) {
      return null;
    }
    try {
      const decoded: unknown = JSON.parse(readFileSync(dependencies.markerPath, 'utf8'));
      if (typeof decoded === 'object' && decoded !== null && 'version' in decoded) {
        return decoded as MigrationAttemptMarker;
      }
    } catch {
      // A damaged marker is not itself a reason to refuse to start.
      logger.warn('Migration marker could not be read; ignoring it');
    }
    return null;
  }

  function writeMarker(marker: MigrationAttemptMarker): void {
    writeFileSync(dependencies.markerPath, JSON.stringify(marker, null, 2), 'utf8');
  }

  function clearMarker(): void {
    if (existsSync(dependencies.markerPath)) {
      rmSync(dependencies.markerPath, { force: true });
    }
  }

  function applyOne(db: Database, migration: Migration): number {
    const startedAt = performance.now();
    const checksum = computeMigrationChecksum(migration);

    for (const statement of migration.preStatements ?? []) {
      db.exec(statement);
    }

    // Toggled OUTSIDE the transaction: PRAGMA foreign_keys is a documented
    // silent no-op while one is pending, so doing it inside would appear to
    // work and change nothing.
    if (migration.foreignKeys === 'off') {
      db.pragma('foreign_keys = OFF');
    }

    try {
      const run = db.transaction(() => {
        for (const statement of migration.statements) {
          // exec(), not prepare().run(): prepare rejects multi-statement text
          // and trailing comments, both of which appear in real DDL.
          db.exec(statement);
        }
        // Bookkeeping is INSIDE the transaction. A power cut between a
        // committed DDL change and a separate bookkeeping write would leave
        // the schema ahead of the record, and the next boot would re-run the
        // migration into "table already exists".
        db.prepare(
          `INSERT INTO ${TABLES.MIGRATIONS}
             (version, name, checksum, applied_at, app_version, duration_ms)
           VALUES (?, ?, ?, ?, ?, ?)`,
        ).run(
          migration.version,
          migration.name,
          checksum,
          nowIso(),
          dependencies.appVersion,
          Math.round(performance.now() - startedAt),
        );
      });
      run.immediate();
    } finally {
      if (migration.foreignKeys === 'off') {
        db.pragma('foreign_keys = ON');
      }
    }

    for (const statement of migration.postStatements ?? []) {
      db.exec(statement);
    }

    // A table rebuild is unsafe without this: with foreign keys disabled the
    // rebuild can leave dangling references that no constraint caught.
    if (migration.foreignKeys === 'off') {
      const violations = db.pragma('foreign_key_check');
      if (Array.isArray(violations) && violations.length > 0) {
        throw new AppError(
          APP_ERROR_CODES.DB_MIGRATION_FAILED,
          'A database upgrade left the data inconsistent and was stopped.',
          { details: { version: migration.version, violations: violations.length } },
        );
      }
    }

    return Math.round(performance.now() - startedAt);
  }

  function migrate(): MigrationOutcome {
    const db = dependencies.connection.handle();

    const duplicates = findDuplicateVersions(MIGRATIONS);
    if (duplicates.length > 0) {
      throw new AppError(
        APP_ERROR_CODES.DB_MIGRATION_FAILED,
        'The application contains conflicting database upgrades and cannot start.',
        { details: { duplicates } },
      );
    }

    assertNotDowngrade(db);
    bootstrapMigrationsTable(db);

    const applied = readApplied(db);
    const appliedVersions = new Set(applied.map((row) => row.version));

    /*
     * Apply anything not yet applied, ascending — do NOT refuse on gaps in the
     * shipped list. A last-minute release cut or an ordinary branch merge that
     * renumbers a migration would otherwise take every till in the field
     * offline over a cosmetic numbering hole. Rails and Django behave this way
     * for the same reason.
     */
    const pending = MIGRATIONS.filter((migration) => !appliedVersions.has(migration.version)).sort(
      (left, right) => left.version - right.version,
    );

    if (pending.length === 0) {
      clearMarker();
      return {
        applied: [],
        schemaVersion: readScalarNumber(
          db.prepare(`SELECT coalesce(max(version), 0) AS n FROM ${TABLES.MIGRATIONS}`).get(),
        ),
        checksumMismatches: findChecksumMismatches(),
      };
    }

    const pendingVersions = pending.map((migration) => migration.version);
    const highest = Math.max(...pendingVersions);
    const lowest = Math.min(...pendingVersions);
    if (appliedVersions.size > 0 && lowest < Math.max(...appliedVersions)) {
      logger.warn('Applying an out-of-order migration', { version: lowest });
    }

    /*
     * Refuse to retry a migration that already failed.
     *
     * Without this, a deterministic failure — a CHECK violated by existing
     * rows, a UNIQUE index on data that has duplicates — becomes an infinite
     * boot loop: the transaction rolls back cleanly, the app exits, the next
     * launch tries the identical migration and fails identically. The old
     * installer is gone because auto-update replaced it, so the till is dead
     * until someone physically visits. Stopping here instead lets the operator
     * restore the snapshot.
     */
    const marker = readMarker();
    if (marker !== null && !appliedVersions.has(marker.version)) {
      throw new AppError(
        APP_ERROR_CODES.DB_MIGRATION_RETRY_BLOCKED,
        'A previous database upgrade did not finish. Restore the most recent backup, or contact support before retrying.',
        { details: { version: marker.version, startedAt: marker.startedAt } },
      );
    }

    const backupPath = dependencies.createPreMigrationBackup(highest);
    writeMarker({
      version: highest,
      name: pending.find((migration) => migration.version === highest)?.name ?? 'unknown',
      startedAt: nowIso(),
      appVersion: dependencies.appVersion,
      backupPath,
    });

    const appliedNow: number[] = [];
    try {
      for (const migration of pending) {
        logger.info('Applying migration', { version: migration.version, name: migration.name });
        const durationMs = applyOne(db, migration);
        appliedNow.push(migration.version);
        logger.info('Migration applied', { version: migration.version, durationMs });
      }
    } catch (error) {
      logger.error('Migration failed; the transaction was rolled back', { error });
      throw error instanceof AppError
        ? error
        : toDatabaseError(error, APP_ERROR_CODES.DB_MIGRATION_FAILED);
    }

    clearMarker();

    return {
      applied: appliedNow,
      schemaVersion: readScalarNumber(
        db.prepare(`SELECT coalesce(max(version), 0) AS n FROM ${TABLES.MIGRATIONS}`).get(),
      ),
      checksumMismatches: findChecksumMismatches(),
    };
  }

  /**
   * Compare recorded checksums against the shipped source.
   *
   * The result is reported as *degraded*, never as a refusal to start. This
   * detects developer-side drift — someone editing a migration that already
   * shipped — which is a build-time bug. Turning it into a startup refusal
   * would close a restaurant over a source-control mistake it cannot fix.
   */
  function findChecksumMismatches(): readonly number[] {
    const db = dependencies.connection.handle();
    const shipped = new Map(
      MIGRATIONS.map((migration) => [migration.version, computeMigrationChecksum(migration)]),
    );
    return readApplied(db)
      .filter((row) => {
        const expected = shipped.get(row.version);
        return expected !== undefined && expected !== row.checksum;
      })
      .map((row) => row.version);
  }

  return {
    migrate,
    listApplied(): readonly AppliedMigrationRow[] {
      return readApplied(dependencies.connection.handle());
    },
    findChecksumMismatches,
  };
}
