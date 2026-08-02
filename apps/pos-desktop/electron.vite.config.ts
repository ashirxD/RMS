import { resolve } from 'node:path';

import react from '@vitejs/plugin-react';
import { defineConfig, externalizeDepsPlugin } from 'electron-vite';
import tsconfigPaths from 'vite-tsconfig-paths';

import { contentSecurityPolicyPlugin } from './build-plugins/content-security-policy';

/**
 * `externalizeDepsPlugin` leaves everything listed in `dependencies` as a
 * runtime `require`, which is exactly right for native modules that cannot be
 * bundled (better-sqlite3, from Sprint 2) and exactly wrong for everything
 * else — see the `//dependencies` note in package.json.
 *
 * Workspace packages are additionally excluded as a permanent guard. They ship
 * TypeScript source, so externalising one would emit
 * `require('@rms/shared-utils')` into the bundle and fail at runtime with a
 * syntax error. Moving them into `dependencies` is a natural instinct; this
 * exclusion makes it harmless.
 */
const WORKSPACE_PACKAGES = ['@rms/shared-types', '@rms/shared-utils', '@rms/receipt-templates'];

export default defineConfig(({ mode }) => {
  const isDevelopment = mode !== 'production';

  return {
    /* ---------------------------------------------------------------------
     * Main process — Node privileges, owns SQLite, the printer and the window.
     * Built as CommonJS so that `__dirname` resolves and so the preload script
     * stays loadable under `sandbox: true`, which does not support ESM.
     * ------------------------------------------------------------------- */
    main: {
      plugins: [externalizeDepsPlugin({ exclude: WORKSPACE_PACKAGES }), tsconfigPaths()],
      envPrefix: 'MAIN_VITE_',
      build: {
        outDir: 'out/main',
        minify: !isDevelopment,
        sourcemap: isDevelopment ? 'inline' : false,
        rollupOptions: {
          input: { index: resolve(__dirname, 'src/electron/main/index.ts') },
        },
      },
    },

    /* ---------------------------------------------------------------------
     * Preload — the only code allowed to call `contextBridge`. Kept minimal
     * because it is the entire attack surface between the sandbox and Node.
     * ------------------------------------------------------------------- */
    preload: {
      plugins: [externalizeDepsPlugin({ exclude: WORKSPACE_PACKAGES }), tsconfigPaths()],
      envPrefix: 'PRELOAD_VITE_',
      build: {
        outDir: 'out/preload',
        minify: !isDevelopment,
        sourcemap: isDevelopment ? 'inline' : false,
        rollupOptions: {
          input: { index: resolve(__dirname, 'src/electron/preload/index.ts') },
        },
      },
    },

    /* ---------------------------------------------------------------------
     * Renderer — sandboxed Chromium. No Node, no filesystem, no database.
     * ------------------------------------------------------------------- */
    renderer: {
      root: __dirname,
      plugins: [react(), tsconfigPaths(), contentSecurityPolicyPlugin({ isDevelopment })],
      envPrefix: 'VITE_',
      build: {
        outDir: 'out/renderer',
        emptyOutDir: true,
        sourcemap: isDevelopment,
        // Chromium version is fixed by Electron, so there is no reason to
        // down-level past what it already supports.
        target: 'chrome128',
        /*
         * Vite's 500 kB warning is a heuristic about network transfer cost. The
         * renderer here is read from the local asar archive over `file://`, so
         * bundle size costs disk, not latency, and the threshold does not
         * apply. Raised rather than silenced so a genuinely pathological
         * regression still surfaces.
         */
        chunkSizeWarningLimit: 1500,
        rollupOptions: {
          input: { index: resolve(__dirname, 'index.html') },
        },
        /*
         * No `manualChunks`.
         *
         * Vendor splitting exists to preserve HTTP cache entries across
         * deploys. There is no HTTP cache here: the renderer ships inside the
         * installer, and electron-builder's differential updates diff the
         * package at block level, not per JavaScript chunk. Hand-written chunk
         * groups would therefore buy nothing while adding a list of transitive
         * dependencies that silently rots — the object form matches package
         * entry points only, so a package's internal CommonJS modules escape
         * the group and land back in the application chunk regardless.
         */
      },
      server: {
        strictPort: true,
      },
    },
  };
});
