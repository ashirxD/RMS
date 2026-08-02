import type { BrowserWindowConstructorOptions } from 'electron';

import { resolvePreloadPath } from '../paths';

/**
 * Minimum viable size for a POS layout: an order grid beside a running ticket.
 * Below this the cashier starts scrolling, which costs seconds per order.
 */
export const MIN_WINDOW_WIDTH = 1024;
export const MIN_WINDOW_HEIGHT = 700;

export const DEFAULT_WINDOW_WIDTH = 1440;
export const DEFAULT_WINDOW_HEIGHT = 900;

/** Matches the renderer's page background, so no white flash on cold start. */
export const WINDOW_BACKGROUND_COLOR = '#0f172a';

/**
 * Security-critical `webPreferences`.
 *
 * Isolated into its own frozen object so that the settings which make the
 * renderer safe are reviewed as a unit and cannot be diluted by an unrelated
 * change to window sizing.
 */
export const SECURE_WEB_PREFERENCES: Readonly<
  NonNullable<BrowserWindowConstructorOptions['webPreferences']>
> = Object.freeze({
  /** Renderer globals and preload globals live in separate V8 contexts. */
  contextIsolation: true,
  /** No `require`, no `process`, no `Buffer` in the renderer. */
  nodeIntegration: false,
  nodeIntegrationInWorker: false,
  nodeIntegrationInSubFrames: false,
  /**
   * OS-level sandbox. This is what turns "the UI must not touch SQLite" from a
   * code review rule into a kernel-enforced guarantee. It also constrains the
   * preload script to `electron`'s renderer API only, which is why the preload
   * is kept deliberately small.
   */
  sandbox: true,
  /** Same-origin policy stays on; the renderer is not a privileged page. */
  webSecurity: true,
  allowRunningInsecureContent: false,
  experimentalFeatures: false,
  /** No use for a spell checker on a till, and it downloads dictionaries. */
  spellcheck: false,
  /** `<webview>` bypasses this window's preferences; the app never needs one. */
  webviewTag: false,
});

export function createWindowOptions(): BrowserWindowConstructorOptions {
  return {
    width: DEFAULT_WINDOW_WIDTH,
    height: DEFAULT_WINDOW_HEIGHT,
    minWidth: MIN_WINDOW_WIDTH,
    minHeight: MIN_WINDOW_HEIGHT,
    backgroundColor: WINDOW_BACKGROUND_COLOR,
    // Presented only once the renderer has painted, to avoid a blank frame.
    show: false,
    autoHideMenuBar: true,
    webPreferences: {
      ...SECURE_WEB_PREFERENCES,
      preload: resolvePreloadPath(),
    },
  };
}
