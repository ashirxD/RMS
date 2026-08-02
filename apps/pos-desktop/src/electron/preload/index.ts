import { contextBridge } from 'electron';

import { BRIDGE_NAMESPACE } from '@rms/shared-types';

import { createBridge } from './bridge';

/**
 * Preload entry point — the only door between the sandboxed renderer and the
 * privileged main process.
 *
 * Three rules govern this file and everything it imports:
 *
 *   1. No business logic. It is a transport shim; anything with a rule in it
 *      belongs in a main-process service.
 *   2. No Node APIs. The window runs with `sandbox: true`, so only Electron's
 *      renderer-side modules are available here — and relying on nothing else
 *      is what keeps that setting possible.
 *   3. Nothing is exposed that the UI does not demonstrably need. Every method
 *      added below permanently widens the attack surface of the application.
 */
try {
  contextBridge.exposeInMainWorld(BRIDGE_NAMESPACE, createBridge());
} catch (error) {
  // If this throws, `contextIsolation` has been disabled — the renderer would
  // then be running with a shared context, which is a security regression we
  // must never ship silently.
  // eslint-disable-next-line no-console -- no logger is reachable from preload
  console.error('Failed to expose the RMS bridge. Is contextIsolation enabled?', error);
}
