import { app, dialog } from 'electron';

import { APP_ERROR_CODES } from '@rms/shared-types';
import { isAppError } from '@rms/shared-utils';

import { createAppContainer, type AppContainer } from './composition-root';
import { registerAppLifecycle } from './lifecycle/app-lifecycle';
import { resolveBackupDirectory, resolveLogDirectory } from './paths';
import { applySecurityPolicy } from './security/security-policy';

/**
 * Main process entry point.
 *
 * Reads as a sequence of intentions; every step delegates to a focused module.
 * Nothing in this file knows what an order or a receipt is.
 */

/**
 * Failures where the operator has a real action available.
 *
 * A generic "contact support" is the wrong answer when the fix is "restore last
 * night's backup" — forward-only migrations mean a restore is the *only* way
 * out of a failed upgrade, and the old installer is already gone because
 * auto-update replaced it.
 */
const RECOVERABLE_CODES: readonly string[] = [
  APP_ERROR_CODES.DB_CORRUPTED,
  APP_ERROR_CODES.DB_MIGRATION_FAILED,
  APP_ERROR_CODES.DB_MIGRATION_RETRY_BLOCKED,
  APP_ERROR_CODES.DB_SCHEMA_INVALID,
];

/**
 * A failure before the window exists has no UI to report itself in, and a
 * silent exit is indistinguishable from "the shortcut is broken" to restaurant
 * staff. Show a native dialog so the machine can be diagnosed on site.
 */
function reportFatalStartupError(error: unknown, container: AppContainer | undefined): void {
  const code = isAppError(error) ? error.code : APP_ERROR_CODES.UNKNOWN;
  const detail = isAppError(error)
    ? `${error.code}: ${error.message}`
    : error instanceof Error
      ? error.message
      : String(error);

  /*
   * Log BEFORE the dialog, and to a file.
   *
   * `console.error` goes nowhere in a packaged app launched from a Windows
   * shortcut, which would leave phone support with a photograph of a dialog and
   * no stack, no failing migration and no context. The container's logger tees
   * to a file for exactly this moment.
   */
  if (container !== undefined) {
    container.logger.error('Fatal startup error', { error, code });
  } else {
    // eslint-disable-next-line no-console -- the container itself failed to build
    console.error('Fatal startup error before logging was available', error);
  }

  /*
   * Close the database explicitly.
   *
   * `app.exit(1)` does not emit `before-quit`, so `dispose()` would never run —
   * and on this path the database is most likely to be mid-migration, leaving
   * an unbroken WAL and a Windows file lock that a support engineer copying the
   * file will trip over. Sprint 1 promised a checkpoint on close; this is what
   * makes the promise true on the failure path as well as the happy one.
   */
  try {
    container?.database.connection.close();
  } catch {
    // Never let cleanup mask the original failure.
  }

  const recoverable = RECOVERABLE_CODES.includes(code);
  const buttons = recoverable
    ? ['Close', 'Open backups folder', 'Open logs folder']
    : ['Close', 'Open logs folder'];

  const choice = dialog.showMessageBoxSync({
    type: 'error',
    title: 'Restaurant RMS could not start',
    message: 'Restaurant RMS could not start.',
    detail: recoverable
      ? `${detail}\n\nA backup of your data was taken before the upgrade. Restore the most recent backup, or send the log file to support.`
      : `${detail}\n\nPlease send the log file to support.`,
    buttons,
    defaultId: 0,
    noLink: true,
  });

  const clicked = buttons[choice];
  if (clicked === 'Open backups folder') {
    void openFolder(resolveBackupDirectory());
  } else if (clicked === 'Open logs folder') {
    void openFolder(resolveLogDirectory());
  }

  app.exit(1);
}

async function openFolder(path: string): Promise<void> {
  const { shell } = await import('electron');
  await shell.openPath(path);
}

async function bootstrap(): Promise<void> {
  // Hoisted so the catch can dispose it. Scoping this to the `try` was the
  // defect that left the connection open on every failure path.
  let container: AppContainer | undefined;

  try {
    container = createAppContainer();

    // Windows-specific: correct taskbar grouping and notification attribution.
    app.setAppUserModelId(container.config.appUserModelId);

    applySecurityPolicy({ config: container.config, logger: container.logger });
    registerAppLifecycle(container);

    await app.whenReady();

    /*
     * The database startup sequence:
     *   open -> migrate -> verify -> seed if empty -> load settings -> load menu
     *
     * Runs here rather than inside `createAppContainer()` for two reasons: it
     * keeps that function synchronous and purely constructive, and it puts the
     * whole sequence after `whenReady()` so the failure path has a working
     * dialog.
     */
    const result = container.database.bootstrap.run();

    await container.mainWindow.open();

    container.logger.info('Application ready', {
      startedAt: container.config.startedAt,
      environment: container.config.environment,
      schemaVersion: result.schemaVersion,
      seeded: result.seeded,
      menuItems: result.itemCount,
    });
  } catch (error) {
    reportFatalStartupError(error, container);
  }
}

/**
 * Refuse to start a second copy.
 *
 * Claimed before the container is built, so a double launch never gets as far
 * as opening the database. Two processes writing the same SQLite file would
 * produce split ticket numbering and duplicate receipts.
 */
if (app.requestSingleInstanceLock()) {
  void bootstrap();
} else {
  app.quit();
}
