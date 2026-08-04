export const HEALTH_STATUSES = {
  HEALTHY: 'healthy',
  DEGRADED: 'degraded',
  UNHEALTHY: 'unhealthy',
} as const;

export type HealthStatus = (typeof HEALTH_STATUSES)[keyof typeof HEALTH_STATUSES];

export const HEALTH_CHECK_IDS = {
  INTEGRITY: 'integrity',
  FOREIGN_KEYS: 'foreign-keys',
  SCHEMA_TABLES: 'schema-tables',
  SCHEMA_COLUMNS: 'schema-columns',
  MIGRATION_CHECKSUMS: 'migration-checksums',
  ORPHANED_ROWS: 'orphaned-rows',
  JOURNAL_MODE: 'journal-mode',
  DISK_SPACE: 'disk-space',
  BACKUP_AGE: 'backup-age',
} as const;

export type HealthCheckId = (typeof HEALTH_CHECK_IDS)[keyof typeof HEALTH_CHECK_IDS];

export interface HealthCheckResultDto {
  readonly id: HealthCheckId;
  readonly label: string;
  readonly status: HealthStatus;
  /** Operator-facing summary. Never contains a path or SQL. */
  readonly detail: string;
  readonly durationMs: number;
}

export interface AppliedMigrationDto {
  readonly version: number;
  readonly name: string;
  readonly appliedAt: string;
  readonly appVersion: string;
  readonly durationMs: number;
  /** False when the shipped migration no longer hashes to the recorded value. */
  readonly checksumMatches: boolean;
}

export interface TableStatisticDto {
  readonly table: string;
  readonly rowCount: number;
}

export interface DatabaseStatusDto {
  readonly status: HealthStatus;
  readonly checks: readonly HealthCheckResultDto[];
  readonly schemaVersion: number;
  readonly expectedSchemaVersion: number;
  readonly journalMode: string;
  readonly pageSizeBytes: number;
  readonly databaseSizeBytes: number;
  readonly walSizeBytes: number;
  readonly freeDiskBytes: number | null;
  readonly migrations: readonly AppliedMigrationDto[];
  readonly tables: readonly TableStatisticDto[];
  readonly lastCheckedAt: string;
  /**
   * Directory holding the database. Shown on the diagnostics screen so a
   * support engineer can be directed to it; this is the one place a path is
   * deliberately surfaced, and only on an operator-initiated screen.
   */
  readonly dataDirectory: string;
}

export const BACKUP_REASONS = {
  MANUAL: 'manual',
  STARTUP: 'startup',
  PRE_MIGRATION: 'pre-migration',
  SCHEDULED: 'scheduled',
} as const;

export type BackupReason = (typeof BACKUP_REASONS)[keyof typeof BACKUP_REASONS];

export interface BackupDto {
  readonly fileName: string;
  readonly reason: BackupReason;
  readonly createdAt: string;
  readonly sizeBytes: number;
  /** Result of opening the copy and running `quick_check` after writing it. */
  readonly verified: boolean;
  readonly schemaVersion: number | null;
}

export interface BackupListDto {
  readonly directory: string;
  readonly backups: readonly BackupDto[];
  readonly totalSizeBytes: number;
  readonly retentionCount: number;
}
