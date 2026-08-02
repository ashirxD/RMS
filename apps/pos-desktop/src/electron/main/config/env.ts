import { APP_ERROR_CODES } from '@rms/shared-types';
import { AppError } from '@rms/shared-utils';
import { z } from 'zod';

import { LOG_LEVELS } from '../logging/logger';

/**
 * Coerces the string forms an environment variable can legitimately take into a
 * boolean. Anything else is a configuration error, not a falsy value — silently
 * treating a typo as `false` is how a till ends up in an unexpected mode.
 */
const booleanFromEnv = z
  .enum(['true', 'false', '1', '0'])
  .transform((value) => value === 'true' || value === '1');

const mainEnvSchema = z.object({
  logLevel: z.enum(LOG_LEVELS).default('info'),
  openDevTools: booleanFromEnv.default(false),
});

export type MainEnv = z.infer<typeof mainEnvSchema>;

/**
 * Reads each variable by explicit member access.
 *
 * Vite performs a *textual* substitution of `import.meta.env.MAIN_VITE_X`, so
 * the env object cannot be spread or iterated — it does not exist as an object
 * at runtime. Listing keys explicitly is therefore required, and it doubles as
 * the documented inventory of build-time configuration.
 *
 * Run-time `RMS_*` variables take precedence so that a support engineer can
 * change behaviour on a customer machine without shipping a new build.
 */
function readRawEnv(): Record<string, unknown> {
  return {
    logLevel: process.env['RMS_LOG_LEVEL'] ?? import.meta.env.MAIN_VITE_LOG_LEVEL,
    openDevTools: process.env['RMS_OPEN_DEVTOOLS'] ?? import.meta.env.MAIN_VITE_OPEN_DEVTOOLS,
  };
}

/**
 * Validate main-process configuration once, at startup.
 *
 * Failing here crashes the launch with an actionable message. The alternative —
 * discovering a bad value when a cashier presses "Print" during service — is
 * the failure mode this function exists to prevent.
 */
export function loadMainEnv(): MainEnv {
  const raw = readRawEnv();

  // `undefined` must reach Zod so `.default()` applies; empty strings from an
  // unset .env entry must not be treated as a provided value.
  const normalised = Object.fromEntries(
    Object.entries(raw).filter(([, value]) => value !== undefined && value !== ''),
  );

  const parsed = mainEnvSchema.safeParse(normalised);

  if (!parsed.success) {
    throw new AppError(
      APP_ERROR_CODES.SYSTEM_CONFIGURATION_INVALID,
      'Main process environment configuration is invalid. Check the .env file against .env.example.',
      { details: z.treeifyError(parsed.error) },
    );
  }

  return parsed.data;
}
