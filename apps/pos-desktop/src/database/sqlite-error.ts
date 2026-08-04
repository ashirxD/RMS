import { APP_ERROR_CODES, type AppErrorCode } from '@rms/shared-types';
import { AppError } from '@rms/shared-utils';

/**
 * The shape better-sqlite3 throws. Declared structurally rather than imported,
 * so this module does not depend on the driver's class identity.
 */
interface DriverError {
  readonly code?: unknown;
  readonly message?: unknown;
}

function readDriverCode(cause: unknown): string | null {
  if (typeof cause !== 'object' || cause === null) {
    return null;
  }
  const code = (cause as DriverError).code;
  return typeof code === 'string' ? code : null;
}

/**
 * Driver error code -> application code and a FIXED operator-safe message.
 *
 * The messages are deliberately constant. `AppError` short-circuits the
 * sanitiser in `toSerializedError`, so anything interpolated into a message
 * reaches the renderer verbatim and is rendered inside a `<pre>` on the
 * till — `EPERM ... C:\Users\<owner>\AppData\...` or
 * `UNIQUE constraint failed: menu_items.sku` would put the owner's home
 * directory and the schema on a customer-facing screen.
 */
const DRIVER_CODE_MAP: Readonly<Record<string, { code: AppErrorCode; message: string }>> =
  Object.freeze({
    SQLITE_CONSTRAINT_UNIQUE: {
      code: APP_ERROR_CODES.DB_CONSTRAINT_VIOLATION,
      message: 'Another record already uses one of these values.',
    },
    SQLITE_CONSTRAINT_PRIMARYKEY: {
      code: APP_ERROR_CODES.DB_CONSTRAINT_VIOLATION,
      message: 'Another record already uses one of these values.',
    },
    SQLITE_CONSTRAINT_FOREIGNKEY: {
      code: APP_ERROR_CODES.DB_CONSTRAINT_VIOLATION,
      message: 'This record refers to something that no longer exists.',
    },
    SQLITE_CONSTRAINT_CHECK: {
      code: APP_ERROR_CODES.DB_CONSTRAINT_VIOLATION,
      message: 'One of the values supplied is outside the range this field allows.',
    },
    SQLITE_CONSTRAINT_NOTNULL: {
      code: APP_ERROR_CODES.DB_CONSTRAINT_VIOLATION,
      message: 'A required value was missing.',
    },
    SQLITE_CONSTRAINT_TRIGGER: {
      code: APP_ERROR_CODES.DB_CONSTRAINT_VIOLATION,
      message: 'That change is not allowed while related records still exist.',
    },
    SQLITE_BUSY: {
      code: APP_ERROR_CODES.DB_LOCKED,
      message:
        'The database is in use by another program. Close any backup or database tool and retry.',
    },
    SQLITE_BUSY_SNAPSHOT: {
      code: APP_ERROR_CODES.DB_LOCKED,
      message: 'Another change was saved at the same moment. Please retry.',
    },
    SQLITE_LOCKED: {
      code: APP_ERROR_CODES.DB_LOCKED,
      message: 'The database is temporarily locked. Please retry.',
    },
    SQLITE_CORRUPT: {
      code: APP_ERROR_CODES.DB_CORRUPTED,
      message: 'The local database is damaged. Restore the most recent backup.',
    },
    SQLITE_NOTADB: {
      code: APP_ERROR_CODES.DB_CORRUPTED,
      message: 'The local database file is not a valid database.',
    },
    SQLITE_READONLY: {
      code: APP_ERROR_CODES.DB_READONLY,
      message: 'The database is read-only. Check the folder permissions on this machine.',
    },
    SQLITE_FULL: {
      code: APP_ERROR_CODES.DB_DISK_FULL,
      message: 'The disk is full. Free some space and retry.',
    },
    SQLITE_IOERR: {
      code: APP_ERROR_CODES.DB_WRITE_FAILED,
      message: 'The database could not be read from or written to.',
    },
    SQLITE_CANTOPEN: {
      code: APP_ERROR_CODES.DB_OPEN_FAILED,
      message: 'The database file could not be opened.',
    },
  });

/**
 * Convert anything thrown by the driver into a safe {@link AppError}.
 *
 * The original error travels as `options.cause` — which `toSerialized()` never
 * reads — so the full detail reaches the main-process log while the renderer
 * receives only the fixed message above.
 */
export function toDatabaseError(cause: unknown, fallback?: AppErrorCode): AppError {
  if (cause instanceof AppError) {
    return cause;
  }

  const driverCode = readDriverCode(cause);
  // Match the most specific code first, then the SQLITE_XXX family prefix.
  const mapped =
    driverCode !== null
      ? (DRIVER_CODE_MAP[driverCode] ??
        DRIVER_CODE_MAP[driverCode.split('_').slice(0, 2).join('_')])
      : undefined;

  if (mapped !== undefined) {
    return new AppError(mapped.code, mapped.message, { cause });
  }

  return new AppError(
    fallback ?? APP_ERROR_CODES.DB_WRITE_FAILED,
    'The local database could not complete that operation.',
    { cause },
  );
}

/** True when the error indicates the database file itself is damaged. */
export function isCorruptionError(cause: unknown): boolean {
  const driverCode = readDriverCode(cause);
  return driverCode === 'SQLITE_CORRUPT' || driverCode === 'SQLITE_NOTADB';
}
