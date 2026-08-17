import { createContext } from 'react';

import type { UserDto } from '@rms/shared-types';

import type { Permission } from '@/domain/user/permissions';

/**
 * Master switch for every authentication insertion point in the renderer.
 *
 * While `false`:
 *   - `SessionProvider` supplies a session with no operator;
 *   - `usePermission` / `usePermissionCheck` answer `true` for everything;
 *   - `RequireAuth` renders its children unconditionally.
 *
 * So the shell has the *shape* of an authenticated application while behaving
 * exactly as it does today. That is the whole point: the guards, the filters
 * and the session consumers all exist and are exercised on every render, so
 * turning authentication on is a one-line change rather than a re-plumbing.
 *
 * Do not flip this by hand. There is no sign-in flow yet — no `auth:sign-in`
 * channel, no `AuthService`, and `LoginPage` is still the Sprint 1 placeholder
 * that navigates to the dashboard on any input. Flipping it before those exist
 * makes the application unreachable. It is flipped *by* the authentication
 * milestone, together with them.
 *
 * Widened to `boolean` rather than left as the literal `false` on purpose. As
 * a literal type, every `if (AUTH_ENABLED)` branch is provably dead — which
 * `@typescript-eslint/no-unnecessary-condition` reports as an error and
 * `allowUnreachableCode: false` rejects, so the guards could not be written at
 * all. The widening keeps them compiled and type-checked while they are
 * inert. It is an assertion rather than a `: boolean` annotation only because
 * `@typescript-eslint/no-inferrable-types` rejects the annotation; nothing
 * unsafe is being asserted, the type is merely made less specific.
 */
export const AUTH_ENABLED = false as boolean;

/**
 * Who is operating the till, and what they are allowed to do.
 *
 * Permissions are a flat list rather than the role itself, because that is the
 * question the UI actually asks — "may this operator manage the menu?" — and
 * resolving the role to its grants once, here, keeps every call site from
 * re-deriving it.
 */
export interface Session {
  /** The signed-in operator, or `null` when no shift has been started. */
  readonly user: UserDto | null;
  /** Granted by the operator's role. Empty while signed out. */
  readonly permissions: readonly Permission[];
  readonly isAuthenticated: boolean;
  /**
   * End the shift.
   *
   * A no-op beyond clearing local state today: there is no server session to
   * invalidate and nothing is persisted, so signing out is forgetting.
   */
  signOut: () => void;
}

/**
 * `null` rather than a default session, for the same reason
 * {@link ServiceContext} is: rendering a consumer outside the provider is a
 * wiring bug that should fail loudly, not silently report a signed-out
 * operator and quietly hide half the navigation.
 */
export const SessionContext = createContext<Session | null>(null);
