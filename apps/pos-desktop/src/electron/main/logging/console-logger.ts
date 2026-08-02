/* eslint-disable no-console -- this module is the single sanctioned console boundary */
import { nowIso } from '@rms/shared-utils';

import { LOG_LEVEL_SEVERITY, type LogContext, type Logger, type LogLevel } from './logger';

interface ConsoleLoggerOptions {
  readonly minimumLevel: LogLevel;
  readonly scopes?: readonly string[];
}

const CONSOLE_WRITERS: Readonly<Record<LogLevel, (message: string, context?: unknown) => void>> =
  Object.freeze({
    debug: (message, context) => {
      console.debug(message, context ?? '');
    },
    info: (message, context) => {
      console.info(message, context ?? '');
    },
    warn: (message, context) => {
      console.warn(message, context ?? '');
    },
    error: (message, context) => {
      console.error(message, context ?? '');
    },
  });

/**
 * Development-grade logger writing single-line, timestamped entries to stdout.
 *
 * Deliberately dependency-free. The production transport (rotating file in
 * `app.getPath('logs')`, plus opt-in crash upload) is a Sprint 2 concern and
 * will implement the same {@link Logger} port, so nothing that consumes a
 * logger will change.
 */
export function createConsoleLogger(options: ConsoleLoggerOptions): Logger {
  const scopes = options.scopes ?? [];
  const threshold = LOG_LEVEL_SEVERITY[options.minimumLevel];
  const prefix = scopes.length > 0 ? `[${scopes.join(':')}] ` : '';

  function write(level: LogLevel, message: string, context?: LogContext): void {
    if (LOG_LEVEL_SEVERITY[level] < threshold) {
      return;
    }
    CONSOLE_WRITERS[level](
      `${nowIso()} ${level.toUpperCase().padEnd(5)} ${prefix}${message}`,
      context,
    );
  }

  return {
    debug: (message, context) => {
      write('debug', message, context);
    },
    info: (message, context) => {
      write('info', message, context);
    },
    warn: (message, context) => {
      write('warn', message, context);
    },
    error: (message, context) => {
      write('error', message, context);
    },
    child: (scope) =>
      createConsoleLogger({ minimumLevel: options.minimumLevel, scopes: [...scopes, scope] }),
  };
}
