/**
 * Every failure the platform can report, as a closed union.
 *
 * Codes are stable identifiers: they are logged, and eventually persisted in
 * the sync outbox and surfaced in support tooling. Never rename one — add a new
 * code and deprecate the old.
 *
 * Grouping convention:
 *   - `SYSTEM_*`      infrastructure and configuration
 *   - `IPC_*`         the process boundary itself
 *   - `DB_*`          SQLite: opening, migrating, querying, backing up
 *   - `DOMAIN_*`      a domain invariant was violated (value objects, models)
 *   - `SETTINGS_*`    restaurant / tax / service-charge configuration
 *   - `MENU_*`        categories and menu items
 *   - `PRINTER_*`     printer configuration
 *   - `USER_*`        staff accounts and roles
 *   - `MEDIA_*`       stored images (logos, category and menu-item pictures)
 *   - future sprints add `ORDER_*`, `SYNC_*`
 *
 * A code's *message* is UI copy. It must never contain an interpolated
 * filesystem path, SQL string, row value or driver message — `AppError`
 * short-circuits the sanitiser in `toSerializedError`, so anything put in a
 * message reaches the renderer verbatim and is rendered on the till. Attach the
 * driver error as `options.cause` instead, which is never serialised.
 */
export const APP_ERROR_CODES = {
  /** Fallback for anything that escaped typed handling. */
  UNKNOWN: 'UNKNOWN',

  /** Startup configuration (environment variables) failed schema validation. */
  SYSTEM_CONFIGURATION_INVALID: 'SYSTEM_CONFIGURATION_INVALID',

  /** An inbound IPC payload did not match its declared schema. */
  IPC_VALIDATION_FAILED: 'IPC_VALIDATION_FAILED',

  /** An IPC message arrived from a frame that is not the trusted renderer. */
  IPC_UNTRUSTED_SENDER: 'IPC_UNTRUSTED_SENDER',

  /** No handler is registered for the requested channel. */
  IPC_CHANNEL_NOT_REGISTERED: 'IPC_CHANNEL_NOT_REGISTERED',

  /** The preload bridge is missing — preload failed to load or was blocked. */
  IPC_BRIDGE_UNAVAILABLE: 'IPC_BRIDGE_UNAVAILABLE',

  /** A registered handler threw. The original error is logged, not returned. */
  IPC_HANDLER_FAILED: 'IPC_HANDLER_FAILED',

  /* --- Database ---------------------------------------------------------- */

  /** The database file could not be opened or created. */
  DB_OPEN_FAILED: 'DB_OPEN_FAILED',

  /** A required PRAGMA did not take effect. Neither pragma throws on failure. */
  DB_PRAGMA_REJECTED: 'DB_PRAGMA_REJECTED',

  /** `quick_check` / `integrity_check` reported damage. */
  DB_CORRUPTED: 'DB_CORRUPTED',

  /** Another process holds a lock and did not release it within the timeout. */
  DB_LOCKED: 'DB_LOCKED',

  /** The database or its directory is not writable. */
  DB_READONLY: 'DB_READONLY',

  /** The disk is full. */
  DB_DISK_FULL: 'DB_DISK_FULL',

  /** A migration failed. The transaction rolled back; the schema is unchanged. */
  DB_MIGRATION_FAILED: 'DB_MIGRATION_FAILED',

  /** A previous run of this exact migration already failed; refusing to retry. */
  DB_MIGRATION_RETRY_BLOCKED: 'DB_MIGRATION_RETRY_BLOCKED',

  /** The database was written by a newer build than the one running. */
  DB_SCHEMA_VERSION_UNSUPPORTED: 'DB_SCHEMA_VERSION_UNSUPPORTED',

  /** Expected tables or columns are missing — schema and code disagree. */
  DB_SCHEMA_INVALID: 'DB_SCHEMA_INVALID',

  /** A row failed its schema validation on the way out of SQLite. */
  DB_ROW_INVALID: 'DB_ROW_INVALID',

  /** A UNIQUE / CHECK / FOREIGN KEY constraint rejected a write. */
  DB_CONSTRAINT_VIOLATION: 'DB_CONSTRAINT_VIOLATION',

  /** A row that must exist was not found. */
  DB_NOT_FOUND: 'DB_NOT_FOUND',

  /** A write failed for a reason with no more specific code. */
  DB_WRITE_FAILED: 'DB_WRITE_FAILED',

  /** Creating or verifying a backup failed. */
  DB_BACKUP_FAILED: 'DB_BACKUP_FAILED',

  /** Restoring a backup failed. */
  DB_RESTORE_FAILED: 'DB_RESTORE_FAILED',

  /** Inserting the initial data set failed. */
  DB_SEED_FAILED: 'DB_SEED_FAILED',

  /* --- Domain ------------------------------------------------------------ */

  /** A value object or model was constructed or combined illegally. */
  DOMAIN_INVARIANT_VIOLATED: 'DOMAIN_INVARIANT_VIOLATED',

  /** Arithmetic exceeded the exactly-representable integer range. */
  DOMAIN_ARITHMETIC_OVERFLOW: 'DOMAIN_ARITHMETIC_OVERFLOW',

  /** Two amounts in different currencies were combined. */
  DOMAIN_CURRENCY_MISMATCH: 'DOMAIN_CURRENCY_MISMATCH',

  /* --- Settings ---------------------------------------------------------- */

  /** The restaurant settings row does not exist — the database is unseeded. */
  SETTINGS_NOT_CONFIGURED: 'SETTINGS_NOT_CONFIGURED',

  /** A settings update was rejected by a business rule. */
  SETTINGS_INVALID: 'SETTINGS_INVALID',

  /** The requested tax rate does not exist. */
  SETTINGS_TAX_NOT_FOUND: 'SETTINGS_TAX_NOT_FOUND',

  /** The requested service charge does not exist. */
  SETTINGS_SERVICE_CHARGE_NOT_FOUND: 'SETTINGS_SERVICE_CHARGE_NOT_FOUND',

  /* --- Menu -------------------------------------------------------------- */

  /** The requested category does not exist or is deleted. */
  MENU_CATEGORY_NOT_FOUND: 'MENU_CATEGORY_NOT_FOUND',

  /** The requested item does not exist or is deleted. */
  MENU_ITEM_NOT_FOUND: 'MENU_ITEM_NOT_FOUND',

  /** A menu change was rejected by a business rule. */
  MENU_INVALID: 'MENU_INVALID',

  /** Deleting a category that still has live items. */
  MENU_CATEGORY_NOT_EMPTY: 'MENU_CATEGORY_NOT_EMPTY',

  /* --- Printer ------------------------------------------------------------ */

  /** The requested printer does not exist. */
  PRINTER_NOT_FOUND: 'PRINTER_NOT_FOUND',

  /** A printer change was rejected by a business rule. */
  PRINTER_INVALID: 'PRINTER_INVALID',

  /* --- User --------------------------------------------------------------- */

  /** The requested staff account does not exist or is deactivated. */
  USER_NOT_FOUND: 'USER_NOT_FOUND',

  /** A user change was rejected by a business rule. */
  USER_INVALID: 'USER_INVALID',

  /** An employee code is already assigned to another active account. */
  USER_EMPLOYEE_CODE_TAKEN: 'USER_EMPLOYEE_CODE_TAKEN',

  /** The requested role does not exist. */
  ROLE_NOT_FOUND: 'ROLE_NOT_FOUND',

  /* --- Media -------------------------------------------------------------- */

  /** The supplied data is not a recognised image format. */
  MEDIA_INVALID_IMAGE: 'MEDIA_INVALID_IMAGE',

  /** The supplied image exceeds the size limit. */
  MEDIA_FILE_TOO_LARGE: 'MEDIA_FILE_TOO_LARGE',
} as const;

export type AppErrorCode = (typeof APP_ERROR_CODES)[keyof typeof APP_ERROR_CODES];
