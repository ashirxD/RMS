import type { ReactElement } from 'react';
import { Outlet } from 'react-router';

import { SessionProvider } from '@/store/SessionProvider';
import { ToastProvider } from '@/store/ToastProvider';

/**
 * Pathless root of the route tree.
 *
 * Exists so that the application has exactly one place to mount tree-wide
 * concerns without every layout repeating them. It now carries the two it was
 * always intended to: the operator session and the toast host.
 *
 * Mounted here rather than in `App.tsx` so they sit *inside* the router — the
 * session guard and anything that navigates in response to a notice need
 * routing context, which is not available above `RouterProvider`.
 *
 * Session wraps toasts, not the other way round: a future sign-out will want to
 * raise a notice, so the toast queue must outlive nothing that the session
 * owns. An offline indicator belongs here too, once there is a connectivity
 * service to drive one.
 */
export function RootLayout(): ReactElement {
  return (
    <SessionProvider>
      <ToastProvider>
        <Outlet />
      </ToastProvider>
    </SessionProvider>
  );
}
