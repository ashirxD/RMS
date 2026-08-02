import type { ReactElement } from 'react';
import { Outlet } from 'react-router';

/**
 * Pathless root of the route tree.
 *
 * Exists so that the application has exactly one place to mount tree-wide
 * concerns — the error boundary today, and later a session guard, a global
 * toast host and an offline indicator — without every layout repeating them.
 */
export function RootLayout(): ReactElement {
  return <Outlet />;
}
