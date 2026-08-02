import { app } from 'electron';

import type { AppInfo } from '@rms/shared-types';

import type { AppConfig } from '@/electron/main/config/app-config';

/**
 * Application service exposing facts about the running desktop process.
 *
 * This is the reference implementation of a main-process service: it is an
 * interface plus a factory that takes its dependencies as arguments, so it can
 * be constructed with fakes in a test and swapped at the composition root
 * without any consumer changing.
 */
export interface SystemService {
  getAppInfo(): AppInfo;
}

export interface SystemServiceDependencies {
  readonly config: AppConfig;
}

export function createSystemService(dependencies: SystemServiceDependencies): SystemService {
  const { config } = dependencies;

  return {
    getAppInfo(): AppInfo {
      return {
        name: app.getName(),
        version: app.getVersion(),
        environment: config.environment,
        isPackaged: config.isPackaged,
        platform: process.platform,
        arch: process.arch,
        versions: {
          electron: process.versions.electron,
          chrome: process.versions.chrome,
          node: process.versions.node,
        },
        startedAt: config.startedAt,
      };
    },
  };
}
