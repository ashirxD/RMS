import type { ReactElement } from 'react';
import { Navigate, Outlet } from 'react-router';

import { useSession } from '@/hooks/use-session';
import { ROUTES } from '@/routes/paths';
import { AUTH_ENABLED } from '@/store/session-context';

/**
 * Route guard for the operational area.
 *
 * Mounted as a pathless layout route *outside* `AppLayout`, so a signed-out
 * operator is redirected before the chrome renders rather than seeing it flash
 * and disappear.
 *
 * Structural rather than per-route on purpose: a guard repeated on each route
 * is a guard someone forgets to add to the seventh one. Everything under this
 * branch is protected by construction, so a new admin screen inherits the
 * protection by being placed in the tree.
 *
 * The redirect is unreachable today — {@link AUTH_ENABLED} is `false`, and it
 * has to be, because `LoginPage` is still the Sprint 1 placeholder and
 * redirecting to it would strand the operator on a screen that cannot sign
 * anyone in. It is written now so the authentication milestone flips one
 * constant instead of restructuring the route tree.
 */
export function RequireAuth(): ReactElement {
  const session = useSession();

  if (AUTH_ENABLED && !session.isAuthenticated) {
    return <Navigate to={ROUTES.LOGIN} replace />;
  }

  return <Outlet />;
}
