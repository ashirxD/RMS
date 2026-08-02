import type { ReactElement } from 'react';
import { Outlet } from 'react-router';

import { Sidebar } from '@/components/layout/Sidebar';
import { Topbar } from '@/components/layout/Topbar';

/**
 * Chrome for authenticated, operational screens.
 *
 * The shell is a CSS grid rather than a Bootstrap row/column stack because a
 * till runs full-screen at a fixed size: the sidebar and top bar must never
 * scroll, and only the content region may. Bootstrap's fluid grid would let the
 * whole page scroll away, which loses the navigation mid-service.
 */
export function AppLayout(): ReactElement {
  return (
    <div className="app-shell">
      <Topbar />
      <Sidebar />
      <main className="app-content" id="main-content">
        <Outlet />
      </main>
    </div>
  );
}
