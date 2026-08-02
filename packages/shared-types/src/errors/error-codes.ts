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
 *   - future sprints add `ORDER_*`, `PRINTER_*`, `SYNC_*`, `DB_*`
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
} as const;

export type AppErrorCode = (typeof APP_ERROR_CODES)[keyof typeof APP_ERROR_CODES];
