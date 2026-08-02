import { join } from 'node:path';

/**
 * Filesystem layout of the built application, resolved relative to the compiled
 * main bundle.
 *
 * electron-vite emits `out/main`, `out/preload` and `out/renderer` side by side,
 * and `electron-builder` preserves that layout inside `app.asar`. These helpers
 * therefore resolve correctly in development and in a packaged build without a
 * branch.
 *
 * Centralised because three modules need the renderer entry path — the window
 * that loads it, and the security policy and IPC router that must recognise it
 * as trusted. Three independent `join()` calls would be three chances for the
 * security check to drift away from what is actually loaded.
 */

export function resolvePreloadPath(): string {
  return join(__dirname, '../preload/index.js');
}

export function resolveRendererIndexPath(): string {
  return join(__dirname, '../renderer/index.html');
}
