import { statfsSync, statSync } from 'node:fs';

import type { Database } from 'better-sqlite3';

import {
  HEALTH_CHECK_IDS,
  HEALTH_STATUSES,
  type DatabaseStatusDto,
  type HealthCheckId,
  type HealthCheckResultDto,
  type HealthStatus,
  type TableStatisticDto,
} from '@rms/shared-types';
import { nowIso } from '@rms/shared-utils';

import { EXPECTED_SCHEMA_VERSION } from '@/database/migrations';
import { readColumnTexts, readScalarNumber } from '@/database/scalar';
import {
  APPLICATION_TABLES,
  EXPECTED_COLUMNS,
  SOFT_DELETE_RELATIONS,
  SYSTEM_SETTING_KEYS,
  TABLES,
  type TableName,
} from '@/database/schema';
import type { Logger } from '@/electron/main/logging/logger';
import type { SystemSettingRepository } from '@/repositories/settings.repository';

import type { BackupService } from './backup.service';
import type { MigrationService } from './migration.service';
import type { SqliteConnectionService } from './sqlite-connection.service';

const BACKUP_STALE_AFTER_HOURS = 48;

export interface HealthCheckServiceDependencies {
  readonly connection: SqliteConnectionService;
  readonly migrations: MigrationService;
  readonly backups: BackupService;
  readonly systemSettings: SystemSettingRepository;
  readonly dataDirectory: string;
  readonly logger: Logger;
}

export interface HealthCheckService {
  /** Fast check, safe to run at every startup. */
  check(): DatabaseStatusDto;
  /** Full `integrity_check`. Operator-initiated, or after an unclean shutdown. */
  deepCheck(): DatabaseStatusDto;
}

function worst(statuses: readonly HealthStatus[]): HealthStatus {
  if (statuses.includes(HEALTH_STATUSES.UNHEALTHY)) {
    return HEALTH_STATUSES.UNHEALTHY;
  }
  if (statuses.includes(HEALTH_STATUSES.DEGRADED)) {
    return HEALTH_STATUSES.DEGRADED;
  }
  return HEALTH_STATUSES.HEALTHY;
}

export function createHealthCheckService(
  dependencies: HealthCheckServiceDependencies,
): HealthCheckService {
  const logger = dependencies.logger.child('health');

  function timed(
    id: HealthCheckId,
    label: string,
    run: () => { status: HealthStatus; detail: string },
  ): HealthCheckResultDto {
    const startedAt = performance.now();
    try {
      const outcome = run();
      return { id, label, ...outcome, durationMs: Math.round(performance.now() - startedAt) };
    } catch (error) {
      logger.error('Health check threw', { id, error });
      return {
        id,
        label,
        status: HEALTH_STATUSES.UNHEALTHY,
        detail: 'The check could not be completed.',
        durationMs: Math.round(performance.now() - startedAt),
      };
    }
  }

  function checkIntegrity(db: Database, deep: boolean): HealthCheckResultDto {
    /*
     * `quick_check` at startup, `integrity_check` only on request or after an
     * unclean shutdown. `integrity_check` reads and verifies every page and
     * every index entry; on a till a year into service that is a multi-second
     * fully-blocking call at open-of-shift, while `quick_check` skips index
     * content verification and is dramatically cheaper.
     */
    const pragma = deep ? 'integrity_check(100)' : 'quick_check';
    return timed(
      HEALTH_CHECK_IDS.INTEGRITY,
      deep ? 'Full integrity check' : 'Quick integrity check',
      () => {
        const result = db.pragma(pragma, { simple: true });
        return result === 'ok'
          ? { status: HEALTH_STATUSES.HEALTHY, detail: 'No damage detected.' }
          : {
              status: HEALTH_STATUSES.UNHEALTHY,
              detail: 'The database reported damage. Restore the most recent backup.',
            };
      },
    );
  }

  function checkForeignKeys(db: Database): HealthCheckResultDto {
    return timed(HEALTH_CHECK_IDS.FOREIGN_KEYS, 'Referential integrity', () => {
      const violations = db.pragma('foreign_key_check');
      const count = Array.isArray(violations) ? violations.length : 0;
      return count === 0
        ? { status: HEALTH_STATUSES.HEALTHY, detail: 'All references resolve.' }
        : {
            status: HEALTH_STATUSES.UNHEALTHY,
            detail: `${String(count)} record(s) refer to something that no longer exists.`,
          };
    });
  }

  function checkTables(db: Database): HealthCheckResultDto {
    return timed(HEALTH_CHECK_IDS.SCHEMA_TABLES, 'Expected tables', () => {
      const present = new Set(
        readColumnTexts(
          db.prepare(`SELECT name FROM sqlite_master WHERE type = 'table'`).all(),
          'name',
        ),
      );
      const missing = APPLICATION_TABLES.filter((table) => !present.has(table));
      return missing.length === 0
        ? {
            status: HEALTH_STATUSES.HEALTHY,
            detail: `${String(APPLICATION_TABLES.length)} tables present.`,
          }
        : {
            status: HEALTH_STATUSES.UNHEALTHY,
            detail: `${String(missing.length)} expected table(s) are missing.`,
          };
    });
  }

  /**
   * Verify columns, not just tables.
   *
   * A renamed column that a mapper still reads produces `undefined` where a
   * price should be, and TypeScript cannot see it because the row type is an
   * assertion. Checking here turns that into a refuse-to-boot instead of a NaN
   * on a receipt during service.
   */
  function checkColumns(db: Database): HealthCheckResultDto {
    return timed(HEALTH_CHECK_IDS.SCHEMA_COLUMNS, 'Expected columns', () => {
      const problems: string[] = [];
      for (const table of Object.keys(EXPECTED_COLUMNS) as TableName[]) {
        const present = new Set(
          readColumnTexts(db.prepare(`SELECT name FROM pragma_table_info(?)`).all(table), 'name'),
        );
        if (present.size === 0) {
          continue;
        }
        for (const column of EXPECTED_COLUMNS[table]) {
          if (!present.has(column)) {
            problems.push(`${table}.${column}`);
          }
        }
      }
      return problems.length === 0
        ? { status: HEALTH_STATUSES.HEALTHY, detail: 'Schema matches the application.' }
        : {
            status: HEALTH_STATUSES.UNHEALTHY,
            detail: `${String(problems.length)} expected column(s) are missing.`,
          };
    });
  }

  /**
   * Soft-deleted parents with live children.
   *
   * `ON DELETE RESTRICT` fires only on hard deletes, which this schema never
   * performs, so `foreign_key_check` provably cannot see a live menu item whose
   * category was soft-deleted — it reports the database as healthy. This asks
   * the question directly.
   */
  function checkOrphans(db: Database): HealthCheckResultDto {
    return timed(HEALTH_CHECK_IDS.ORPHANED_ROWS, 'Orphaned records', () => {
      const problems: string[] = [];
      for (const relation of SOFT_DELETE_RELATIONS) {
        const count = readScalarNumber(
          db
            .prepare(
              `SELECT count(*) AS n FROM ${relation.child} c
                 JOIN ${relation.parent} p ON p.id = c.${relation.childKey}
                WHERE c.deleted_at IS NULL AND p.deleted_at IS NOT NULL`,
            )
            .get(),
        );
        if (count > 0) {
          problems.push(`${String(count)} ${relation.label}`);
        }
      }
      return problems.length === 0
        ? { status: HEALTH_STATUSES.HEALTHY, detail: 'No orphaned records.' }
        : { status: HEALTH_STATUSES.DEGRADED, detail: problems.join('; ') };
    });
  }

  function checkChecksums(): HealthCheckResultDto {
    return timed(HEALTH_CHECK_IDS.MIGRATION_CHECKSUMS, 'Upgrade history', () => {
      const mismatches = dependencies.migrations.findChecksumMismatches();
      return mismatches.length === 0
        ? { status: HEALTH_STATUSES.HEALTHY, detail: 'All upgrades match this build.' }
        : {
            // Degraded, never unhealthy: this is developer-side drift and must
            // not be a reason to stop a restaurant trading.
            status: HEALTH_STATUSES.DEGRADED,
            detail: `${String(mismatches.length)} upgrade(s) differ from this build.`,
          };
    });
  }

  function checkJournalMode(db: Database): HealthCheckResultDto {
    return timed(HEALTH_CHECK_IDS.JOURNAL_MODE, 'Write-ahead logging', () => {
      const mode = db.pragma('journal_mode', { simple: true });
      return mode === 'wal'
        ? { status: HEALTH_STATUSES.HEALTHY, detail: 'Write-ahead logging is active.' }
        : {
            status: HEALTH_STATUSES.DEGRADED,
            detail: 'Write-ahead logging is not active; reporting may block the till.',
          };
    });
  }

  function checkDiskSpace(): { result: HealthCheckResultDto; freeBytes: number | null } {
    let freeBytes: number | null = null;
    const result = timed(HEALTH_CHECK_IDS.DISK_SPACE, 'Free disk space', () => {
      const stats = statfsSync(dependencies.dataDirectory);
      freeBytes = stats.bavail * stats.bsize;
      const megabytes = Math.round(freeBytes / 1_000_000);
      if (freeBytes < 100_000_000) {
        return {
          status: HEALTH_STATUSES.UNHEALTHY,
          detail: `Only ${String(megabytes)} MB free. Free space urgently.`,
        };
      }
      if (freeBytes < 500_000_000) {
        return {
          status: HEALTH_STATUSES.DEGRADED,
          detail: `${String(megabytes)} MB free.`,
        };
      }
      return { status: HEALTH_STATUSES.HEALTHY, detail: `${String(megabytes)} MB free.` };
    });
    return { result, freeBytes };
  }

  function checkBackupAge(): HealthCheckResultDto {
    return timed(HEALTH_CHECK_IDS.BACKUP_AGE, 'Recent backup', () => {
      const last = dependencies.systemSettings.getString(SYSTEM_SETTING_KEYS.LAST_BACKUP_AT);
      if (last === null) {
        return { status: HEALTH_STATUSES.DEGRADED, detail: 'No backup has been taken yet.' };
      }
      const ageHours = (Date.parse(nowIso()) - Date.parse(last)) / 3_600_000;
      return ageHours > BACKUP_STALE_AFTER_HOURS
        ? {
            status: HEALTH_STATUSES.DEGRADED,
            detail: `The last backup is ${String(Math.round(ageHours))} hours old.`,
          }
        : { status: HEALTH_STATUSES.HEALTHY, detail: 'A recent backup exists.' };
    });
  }

  function tableStatistics(db: Database): readonly TableStatisticDto[] {
    return APPLICATION_TABLES.map((table) => ({
      table,
      rowCount: readScalarNumber(db.prepare(`SELECT count(*) AS n FROM ${table}`).get()),
    }));
  }

  function fileSize(path: string): number {
    try {
      return statSync(path).size;
    } catch {
      return 0;
    }
  }

  function build(deep: boolean): DatabaseStatusDto {
    const db = dependencies.connection.handle();
    const disk = checkDiskSpace();

    const checks: readonly HealthCheckResultDto[] = [
      checkIntegrity(db, deep),
      checkForeignKeys(db),
      checkTables(db),
      checkColumns(db),
      checkOrphans(db),
      checkChecksums(),
      checkJournalMode(db),
      disk.result,
      checkBackupAge(),
    ];

    const databasePath = dependencies.connection.databasePath;

    return {
      status: worst(checks.map((check) => check.status)),
      checks,
      schemaVersion: readScalarNumber(
        db.prepare(`SELECT coalesce(max(version), 0) AS n FROM ${TABLES.MIGRATIONS}`).get(),
      ),
      expectedSchemaVersion: EXPECTED_SCHEMA_VERSION,
      journalMode: String(db.pragma('journal_mode', { simple: true })),
      pageSizeBytes: readScalarNumber(db.pragma('page_size'), 'page_size', 0),
      databaseSizeBytes: fileSize(databasePath),
      walSizeBytes: fileSize(`${databasePath}-wal`),
      freeDiskBytes: disk.freeBytes,
      migrations: dependencies.migrations.listApplied().map((row) => ({
        version: row.version,
        name: row.name,
        appliedAt: row.applied_at,
        appVersion: row.app_version,
        durationMs: row.duration_ms,
        checksumMatches: !dependencies.migrations.findChecksumMismatches().includes(row.version),
      })),
      tables: tableStatistics(db),
      lastCheckedAt: nowIso(),
      dataDirectory: dependencies.dataDirectory,
    };
  }

  return {
    check: () => build(false),
    deepCheck: () => build(true),
  };
}
