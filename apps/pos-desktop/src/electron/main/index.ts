import { app, dialog } from 'electron';

import { isAppError } from '@rms/shared-utils';

import { createAppContainer } from './composition-root';
import { registerAppLifecycle } from './lifecycle/app-lifecycle';
import { applySecurityPolicy } from './security/security-policy';

/**
 * Main process entry point.
 *
 * Reads as a sequence of intentions; every step delegates to a focused module.
 * Nothing in this file knows what an order or a receipt is — that separation is
 * what allows the shell to be replaced without touching business logic.
 */

/**
 * A failure before the window exists has no UI to report itself in, and a
 * silent exit is indistinguishable from "the shortcut is broken" to restaurant
 * staff. Show a native dialog so the machine can be diagnosed on site.
 */
function reportFatalStartupError(error: unknown): void {
  const detail = isAppError(error)
    ? `${error.code}: ${error.message}`
    : error instanceof Error
      ? error.message
      : String(error);

  // eslint-disable-next-line no-console -- the logger itself may be what failed
  console.error('Fatal startup error', error);

  dialog.showErrorBox(
    'Restaurant RMS could not start',
    `${detail}\n\nPlease contact support with this message.`,
  );

  app.exit(1);
}

async function bootstrap(): Promise<void> {
  try {
    const container = createAppContainer();

    // Windows-specific: correct taskbar grouping and notification attribution.
    app.setAppUserModelId(container.config.appUserModelId);

    applySecurityPolicy({ config: container.config, logger: container.logger });
    registerAppLifecycle(container);

    await app.whenReady();
    await container.mainWindow.open();

    container.logger.info('Application ready', {
      startedAt: container.config.startedAt,
      environment: container.config.environment,
    });
  } catch (error) {
    reportFatalStartupError(error);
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
