import { BrowserWindow } from 'electron';

import type { AppConfig } from '../config/app-config';
import type { Logger } from '../logging/logger';
import { resolveRendererIndexPath } from '../paths';
import { createWindowOptions } from './window-defaults';

interface MainWindowDependencies {
  readonly config: AppConfig;
  readonly logger: Logger;
}

/**
 * Owns the single operator-facing window.
 *
 * Presented as a small class rather than free functions because window state is
 * genuinely stateful and long-lived, and because a second window type (customer
 * display, print preview) will want the same lifecycle handling.
 */
export class MainWindowController {
  private window: BrowserWindow | null = null;

  public constructor(private readonly dependencies: MainWindowDependencies) {}

  public async open(): Promise<BrowserWindow> {
    if (this.window !== null && !this.window.isDestroyed()) {
      this.window.focus();
      return this.window;
    }

    const window = new BrowserWindow(createWindowOptions());
    this.window = window;

    // Paint-then-show: the window is only mapped once the renderer has produced
    // its first frame, which removes the white flash on a cold start.
    window.once('ready-to-show', () => {
      window.show();
      if (this.dependencies.config.openDevTools) {
        window.webContents.openDevTools({ mode: 'detach' });
      }
    });

    window.on('closed', () => {
      this.window = null;
    });

    window.webContents.on('render-process-gone', (_event, details) => {
      // A crashed renderer must never take the till down silently mid-service.
      this.dependencies.logger.error('Renderer process gone', {
        reason: details.reason,
        exitCode: details.exitCode,
      });
    });

    window.webContents.on('did-fail-load', (_event, errorCode, errorDescription, validatedUrl) => {
      this.dependencies.logger.error('Renderer failed to load', {
        errorCode,
        errorDescription,
        validatedUrl,
      });
    });

    await this.loadRenderer(window);
    return window;
  }

  /**
   * Restore and focus the window, used when a second instance is launched.
   */
  public focus(): void {
    if (this.window === null || this.window.isDestroyed()) {
      return;
    }
    if (this.window.isMinimized()) {
      this.window.restore();
    }
    this.window.focus();
  }

  public getWebContentsId(): number | null {
    return this.window === null || this.window.isDestroyed() ? null : this.window.webContents.id;
  }

  /**
   * Load from the dev server when one is running, otherwise from the packaged
   * bundle. This is the only place in the codebase that needs to know the
   * difference.
   */
  private async loadRenderer(window: BrowserWindow): Promise<void> {
    const { config, logger } = this.dependencies;

    if (config.rendererDevServerUrl !== undefined) {
      logger.debug('Loading renderer from dev server', { url: config.rendererDevServerUrl });
      await window.loadURL(config.rendererDevServerUrl);
      return;
    }

    const indexPath = resolveRendererIndexPath();
    logger.debug('Loading renderer from bundle', { indexPath });
    await window.loadFile(indexPath);
  }
}
