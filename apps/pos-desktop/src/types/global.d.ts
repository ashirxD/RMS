import type { RmsBridge } from '@rms/shared-types';

declare global {
  interface Window {
    /**
     * The preload bridge.
     *
     * Optional on purpose. If the preload script fails to load — a packaging
     * fault, or `contextIsolation` accidentally disabled — this is `undefined`,
     * and the type system forces every call site to acknowledge that instead of
     * crashing on `undefined.system`.
     *
     * Renderer code should not touch this directly; use `getBridge()` from
     * `@/ipc/renderer/ipc-client`, which turns absence into a typed error.
     */
    readonly rms?: RmsBridge;
  }
}

export {};
