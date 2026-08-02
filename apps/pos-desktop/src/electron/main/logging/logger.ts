export const LOG_LEVELS = ['debug', 'info', 'warn', 'error'] as const;

export type LogLevel = (typeof LOG_LEVELS)[number];

/** Structured context attached to a log entry. Never place PII or card data here. */
export type LogContext = Readonly<Record<string, unknown>>;

/**
 * Logging port.
 *
 * Application services depend on this interface, never on `console` or on a
 * concrete logging library. Sprint 1 ships a console adapter; adding a rotating
 * file transport and a crash-report uploader later is a composition-root change
 * with no edits to any service.
 */
export interface Logger {
  debug(message: string, context?: LogContext): void;
  info(message: string, context?: LogContext): void;
  warn(message: string, context?: LogContext): void;
  error(message: string, context?: LogContext): void;

  /**
   * Derive a logger that tags every entry with an additional scope, e.g.
   * `logger.child('ipc').child('system:get-app-info')`.
   */
  child(scope: string): Logger;
}

/** Numeric ordering used for threshold comparison. */
export const LOG_LEVEL_SEVERITY: Readonly<Record<LogLevel, number>> = Object.freeze({
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
});
