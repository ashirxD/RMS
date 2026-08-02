export const RUNTIME_ENVIRONMENTS = {
  DEVELOPMENT: 'development',
  PRODUCTION: 'production',
} as const;

export type RuntimeEnvironment = (typeof RUNTIME_ENVIRONMENTS)[keyof typeof RUNTIME_ENVIRONMENTS];

export interface RuntimeVersions {
  readonly electron: string;
  readonly chrome: string;
  readonly node: string;
}

/**
 * Read-only description of the running desktop application.
 *
 * Surfaced in the UI and attached to support bundles, so it must contain no
 * machine-identifying information beyond platform and architecture.
 */
export interface AppInfo {
  readonly name: string;
  readonly version: string;
  readonly environment: RuntimeEnvironment;
  readonly isPackaged: boolean;
  readonly platform: string;
  readonly arch: string;
  readonly versions: RuntimeVersions;
  /** UTC ISO-8601 timestamp of process start. */
  readonly startedAt: string;
}
