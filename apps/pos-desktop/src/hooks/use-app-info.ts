import type { AppInfo } from '@rms/shared-types';

import { useAsyncValue, type AsyncValue } from './use-async-value';
import { useServices } from './use-services';

/**
 * Read runtime information about the desktop application.
 *
 * Demonstrates the full renderer path in one line of component code:
 *
 *   component → hook → SystemClient → preload bridge → IPC router →
 *   SystemService → Electron
 *
 * The component knows about none of it — only that a hook returns an
 * `AsyncValue<AppInfo>`.
 */
export function useAppInfo(): AsyncValue<AppInfo> {
  const { system } = useServices();
  return useAsyncValue(() => system.getAppInfo(), [system]);
}
