import { app, BrowserWindow } from 'electron';

import type { AppContainer } from '../composition-root';

/**
 * Wire the Electron application lifecycle to the container.
 *
 * Kept separate from `main/index.ts` so that the entry point stays a readable
 * sequence of intentions, and so lifecycle behaviour can be reasoned about (and
 * changed) in one place.
 */
export function registerAppLifecycle(container: AppContainer): void {
  const { logger, mainWindow } = container;

  /*
   * A till must never run two instances. Two processes holding the same SQLite
   * file would produce split ticket numbering and duplicate receipts, so the
   * second launch hands focus back to the first and exits.
   */
  app.on('second-instance', () => {
    logger.info('Second instance launched; focusing the existing window');
    mainWindow.focus();
  });

  app.on('activate', () => {
    // macOS dock behaviour. Harmless on Windows, and keeps the app portable if
    // a manager's machine is ever a Mac.
    if (BrowserWindow.getAllWindows().length === 0) {
      void mainWindow.open();
    }
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });

  app.on('before-quit', () => {
    container.dispose();
  });

  /*
   * Last-resort handlers. An unhandled rejection that silently kills a promise
   * chain mid-order is far worse than a logged, visible failure — from Sprint 2
   * these also flush the write-ahead log before any forced exit.
   */
  process.on('uncaughtException', (error) => {
    logger.error('Uncaught exception in the main process', { error });
  });

  process.on('unhandledRejection', (reason) => {
    logger.error('Unhandled promise rejection in the main process', { reason });
  });
}
