import { migration0001 } from './0001-initial-schema';
import { migration0002 } from './0002-sprint-3a-master-data';
import type { Migration } from './migration';

/**
 * Every migration the running build knows about, ascending.
 *
 * Adding one means appending it here. Never renumber, never edit a version that
 * has shipped — a released migration is immutable, and corrections are new
 * migrations.
 */
export const MIGRATIONS: readonly Migration[] = Object.freeze([migration0001, migration0002]);

/** The schema version a fully-migrated database should report. */
export const EXPECTED_SCHEMA_VERSION: number = MIGRATIONS.reduce(
  (highest, migration) => Math.max(highest, migration.version),
  0,
);

/**
 * Duplicate-version detection.
 *
 * Deliberately *not* gap detection. Refusing to start because the shipped array
 * skips a number turns a last-minute release cut, or an ordinary branch merge
 * that renumbered a migration, into a fleet-wide outage — and it is enforced on
 * customer hardware long after it could be fixed. Rails and Django both apply
 * any unapplied migration regardless of ordinal for exactly this reason.
 *
 * A duplicate version, by contrast, is unambiguously a programming error and is
 * deterministic, so it surfaces in development on the first run.
 */
export function findDuplicateVersions(migrations: readonly Migration[]): readonly number[] {
  const seen = new Set<number>();
  const duplicates = new Set<number>();
  for (const migration of migrations) {
    if (seen.has(migration.version)) {
      duplicates.add(migration.version);
    }
    seen.add(migration.version);
  }
  return [...duplicates];
}

export type { Migration } from './migration';
export { computeMigrationChecksum } from './migration';
