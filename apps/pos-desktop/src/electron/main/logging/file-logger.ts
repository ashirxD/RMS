import { appendFileSync, mkdirSync, readdirSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';

import { nowIso } from '@rms/shared-utils';

import { LOG_LEVEL_SEVERITY, type LogContext, type Logger, type LogLevel } from './logger';

const FILE_PREFIX = 'rms-';
const FILE_SUFFIX = '.log';
const DEFAULT_RETENTION_DAYS = 14;

export interface FileLoggerOptions {
  readonly directory: string;
  readonly minimumLevel: LogLevel;
  readonly retentionDays?: number;
  readonly scopes?: readonly string[];
}

/**
 * Rotating file transport for the {@link Logger} port.
 *
 * Sprint 1 shipped a console adapter and deferred this to Sprint 2 explicitly.
 * It matters more than it looks: a packaged Electron app launched from a
 * Windows shortcut has no attached console, so `console.error` goes nowhere.
 * Without a file, a fatal startup failure gives phone support a photograph of a
 * dialog and nothing else — no stack, no failing migration, no context.
 *
 * One file per UTC day, JSON lines, synchronous writes. Synchronous because the
 * one moment this must not lose a record is the moment before `app.exit(1)`.
 */
export function createFileLogger(options: FileLoggerOptions): Logger {
  const scopes = options.scopes ?? [];
  const threshold = LOG_LEVEL_SEVERITY[options.minimumLevel];
  const retentionDays = options.retentionDays ?? DEFAULT_RETENTION_DAYS;

  let prepared = false;

  function ensureDirectory(): void {
    if (prepared) {
      return;
    }
    mkdirSync(options.directory, { recursive: true });
    pruneOldFiles();
    prepared = true;
  }

  function pruneOldFiles(): void {
    const cutoff = Date.now() - retentionDays * 86_400_000;
    try {
      for (const fileName of readdirSync(options.directory)) {
        if (!fileName.startsWith(FILE_PREFIX) || !fileName.endsWith(FILE_SUFFIX)) {
          continue;
        }
        const path = join(options.directory, fileName);
        if (statSync(path).mtimeMs < cutoff) {
          rmSync(path, { force: true });
        }
      }
    } catch {
      // Log retention is housekeeping; never let it break logging itself.
    }
  }

  function write(level: LogLevel, message: string, context?: LogContext): void {
    if (LOG_LEVEL_SEVERITY[level] < threshold) {
      return;
    }
    try {
      ensureDirectory();
      const timestamp = nowIso();
      const entry = {
        timestamp,
        level,
        scope: scopes.join(':'),
        message,
        ...(context === undefined ? {} : { context: serialise(context) }),
      };
      appendFileSync(
        join(options.directory, `${FILE_PREFIX}${timestamp.slice(0, 10)}${FILE_SUFFIX}`),
        `${JSON.stringify(entry)}\n`,
        'utf8',
      );
    } catch {
      // A logger that throws turns a recoverable problem into a crash.
    }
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
    child: (scope) => createFileLogger({ ...options, scopes: [...scopes, scope] }),
  };
}

/**
 * Make an arbitrary context JSON-safe.
 *
 * `Error` does not survive `JSON.stringify` — it serialises to `{}` — and the
 * stack is the single most useful thing in a diagnostic log, so it is unpacked
 * explicitly along with the `cause` chain that carries the original driver
 * error.
 */
function serialise(context: LogContext): Record<string, unknown> {
  const output: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(context)) {
    output[key] = value instanceof Error ? describeError(value) : value;
  }
  return output;
}

function describeError(error: Error, depth = 0): Record<string, unknown> {
  const described: Record<string, unknown> = {
    name: error.name,
    message: error.message,
    stack: error.stack,
  };
  if ('code' in error) {
    described['code'] = (error as { code?: unknown }).code;
  }
  if (depth < 3 && error.cause instanceof Error) {
    described['cause'] = describeError(error.cause, depth + 1);
  }
  return described;
}

/**
 * Tee one logger into several.
 *
 * Development wants the console; a packaged till needs the file; support
 * benefits from both. Composing at the port keeps every service unaware.
 */
export function combineLoggers(...loggers: readonly Logger[]): Logger {
  return {
    debug: (message, context) => {
      for (const logger of loggers) {
        logger.debug(message, context);
      }
    },
    info: (message, context) => {
      for (const logger of loggers) {
        logger.info(message, context);
      }
    },
    warn: (message, context) => {
      for (const logger of loggers) {
        logger.warn(message, context);
      }
    },
    error: (message, context) => {
      for (const logger of loggers) {
        logger.error(message, context);
      }
    },
    child: (scope) => combineLoggers(...loggers.map((logger) => logger.child(scope))),
  };
}
