import type { ReactElement } from 'react';
import { Outlet } from 'react-router';

import { env } from '@/config/env';

/**
 * Chrome for unauthenticated screens.
 *
 * Deliberately shares nothing with {@link AppLayout}: sign-in must not render
 * navigation to screens the operator cannot yet reach.
 */
export function AuthLayout(): ReactElement {
  return (
    <div className="auth-shell">
      <div className="auth-shell__panel">
        <header className="auth-shell__header">
          <h1 className="auth-shell__brand">{env.appName}</h1>
          <p className="auth-shell__subtitle">Point of Sale Terminal</p>
        </header>
        <Outlet />
      </div>
    </div>
  );
}
