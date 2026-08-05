import { join } from 'node:path';

import { app } from 'electron';

import type { MediaKind } from './media/media-constants';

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

/**
 * Where the SQLite database and its backups live.
 *
 * **Not** `app.getPath('userData')`, which resolves to `%APPDATA%` — the
 * *Roaming* profile. Roaming profiles and OneDrive/folder redirection
 * synchronise that directory, and syncing a live SQLite file is a well-known
 * corruption source. Worse, on a redirected UNC path `PRAGMA journal_mode=WAL`
 * silently returns `delete` rather than failing, because WAL needs a `-shm`
 * shared-memory file that SMB cannot provide — so the app would run with every
 * WAL assumption false and no error anywhere.
 *
 * `%LOCALAPPDATA%` is never roamed. `RMS_DATA_DIR` overrides it so a deployment
 * can point at a dedicated drive or a machine-wide location.
 */
export function resolveDataDirectory(): string {
  const override = process.env['RMS_DATA_DIR'];
  if (override !== undefined && override.trim().length > 0) {
    return override;
  }

  const localAppData = process.env['LOCALAPPDATA'];
  if (process.platform === 'win32' && localAppData !== undefined && localAppData.length > 0) {
    return join(localAppData, app.getName(), 'data');
  }

  return join(app.getPath('userData'), 'data');
}

export function resolveDatabasePath(): string {
  return join(resolveDataDirectory(), 'rms.db');
}

export function resolveBackupDirectory(): string {
  return join(resolveDataDirectory(), 'backups');
}

/**
 * Marker recording that a migration attempt started.
 *
 * A sidecar FILE rather than a database row, deliberately: the whole point is
 * to survive a state in which the database cannot be opened or trusted.
 */
export function resolveMigrationMarkerPath(): string {
  return join(resolveDataDirectory(), 'migration-attempt.json');
}

/** Rotating diagnostic log. `app.getPath('logs')` is a per-user Electron path. */
export function resolveLogDirectory(): string {
  return app.getPath('logs');
}

/**
 * Where stored images (logos, category and menu-item pictures) live.
 *
 * Under the same non-roamed data directory as the database, not
 * `userData` — media is restaurant data, and belongs wherever the backup
 * story already covers.
 */
export function resolveMediaDirectory(): string {
  return join(resolveDataDirectory(), 'media');
}

export function resolveMediaKindDirectory(kind: MediaKind): string {
  return join(resolveMediaDirectory(), kind);
}

/**
 * The value a DB column stores: relative to the media directory, posix-style,
 * so it stays portable if `RMS_DATA_DIR` ever points somewhere else.
 */
export function buildStoredMediaPath(kind: MediaKind, fileName: string): string {
  return `${kind}/${fileName}`;
}

/** Turns a stored value back into an absolute filesystem path for reading. */
export function resolveStoredMediaPath(storedPath: string): string {
  return join(resolveMediaDirectory(), storedPath);
}
