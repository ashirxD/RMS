import { pathToFileURL } from 'node:url';

import { app } from 'electron';

import { RUNTIME_ENVIRONMENTS, type RuntimeEnvironment } from '@rms/shared-types';
import { nowIso } from '@rms/shared-utils';

import type { LogLevel } from '../logging/logger';
import { resolveRendererIndexPath } from '../paths';
import type { RendererTrustPolicy } from '../security/renderer-trust';
import { loadMainEnv } from './env';

/**
 * Windows Application User Model ID.
 *
 * Required for the taskbar to group windows correctly, for jump lists, and for
 * toast notifications to be attributed to the app rather than to "Electron".
 */
const APP_USER_MODEL_ID = 'com.restaurantrms.pos';

/**
 * Fully resolved, immutable configuration for one run of the application.
 *
 * Built once at startup and injected everywhere. No module reads `process.env`
 * or `import.meta.env` directly — that keeps configuration testable and makes
 * the complete set of tunables discoverable in one type.
 */
export interface AppConfig {
  readonly appUserModelId: string;
  readonly environment: RuntimeEnvironment;
  readonly isPackaged: boolean;
  readonly isDevelopment: boolean;
  readonly logLevel: LogLevel;
  readonly openDevTools: boolean;
  /** UTC ISO-8601 timestamp captured at process start. */
  readonly startedAt: string;
  /** What the main process will accept IPC from and allow navigation to. */
  readonly rendererTrust: RendererTrustPolicy;
  /** Dev server URL, present only while `electron-vite dev` is running. */
  readonly rendererDevServerUrl: string | undefined;
}

/**
 * Exactly one renderer source is trusted per run, and it is the one we load.
 *
 * With a dev server running, that is its HTTP origin and `file:` URLs are
 * rejected outright. Serving from disk, it is the single `index.html` we hand
 * to `loadFile` — not the `file:` scheme in general, which would extend trust
 * to every document on the machine.
 */
function resolveRendererTrust(devServerUrl: string | undefined): RendererTrustPolicy {
  if (devServerUrl === undefined) {
    return Object.freeze({
      origins: Object.freeze([]),
      fileUrl: pathToFileURL(resolveRendererIndexPath()).href,
    });
  }

  return Object.freeze({
    origins: Object.freeze([new URL(devServerUrl).origin]),
    fileUrl: undefined,
  });
}

export function createAppConfig(): AppConfig {
  const env = loadMainEnv();

  // electron-vite injects this only while the dev server is running; its
  // absence is the authoritative signal that we are serving built assets.
  // Declared on `ProcessEnv` by `electron-vite/node`, hence dot access.
  const rendererDevServerUrl = process.env.ELECTRON_RENDERER_URL;
  const isDevelopment = !app.isPackaged;

  return Object.freeze({
    appUserModelId: APP_USER_MODEL_ID,
    environment: isDevelopment ? RUNTIME_ENVIRONMENTS.DEVELOPMENT : RUNTIME_ENVIRONMENTS.PRODUCTION,
    isPackaged: app.isPackaged,
    isDevelopment,
    logLevel: env.logLevel,
    // DevTools never open in a packaged build, whatever the environment says.
    openDevTools: env.openDevTools && isDevelopment,
    startedAt: nowIso(),
    rendererTrust: resolveRendererTrust(rendererDevServerUrl),
    rendererDevServerUrl,
  });
}
