import { z } from 'zod';

/**
 * Renderer configuration.
 *
 * Validated with the same Zod discipline as the main process, for the same
 * reason: a missing `VITE_APP_NAME` should fail at boot with a precise message,
 * not render "undefined" on the login screen of a live till.
 *
 * Only build-time `VITE_*` values appear here. The renderer is sandboxed and
 * has no `process`, so run-time overrides are a main-process concern by
 * construction.
 */
const rendererEnvSchema = z.object({
  appName: z.string().min(1).default('Restaurant RMS'),
});

export type RendererEnv = z.infer<typeof rendererEnvSchema>;

function readRawEnv(): Record<string, unknown> {
  // Explicit member access is required: Vite performs a textual substitution,
  // so `import.meta.env` cannot be spread or iterated at run time.
  const raw = { appName: import.meta.env.VITE_APP_NAME };

  return Object.fromEntries(
    Object.entries(raw).filter(([, value]) => value !== undefined && value !== ''),
  );
}

function loadRendererEnv(): RendererEnv {
  const parsed = rendererEnvSchema.safeParse(readRawEnv());

  if (!parsed.success) {
    throw new Error(
      `Renderer environment configuration is invalid: ${JSON.stringify(z.treeifyError(parsed.error))}`,
    );
  }

  return parsed.data;
}

/** Frozen, validated configuration. Resolved once when the bundle is evaluated. */
export const env: Readonly<RendererEnv> = Object.freeze(loadRendererEnv());
