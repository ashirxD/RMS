import { createHashRouter, Navigate, type RouteObject } from 'react-router';

import { AppLayout } from '@/layouts/AppLayout';
import { AuthLayout } from '@/layouts/AuthLayout';
import { RootLayout } from '@/layouts/RootLayout';
import { DashboardPage } from '@/pages/DashboardPage';
import { DatabaseStatusPage } from '@/pages/DatabaseStatusPage';
import { ErrorPage } from '@/pages/ErrorPage';
import { LoginPage } from '@/pages/LoginPage';
import { MenuManagementPage } from '@/pages/MenuManagementPage';
import { NotFoundPage } from '@/pages/NotFoundPage';
import { RestaurantSettingsPage } from '@/pages/RestaurantSettingsPage';

import { ROUTES } from './paths';

const routes: readonly RouteObject[] = [
  {
    path: ROUTES.ROOT,
    element: <RootLayout />,
    errorElement: <ErrorPage />,
    children: [
      { index: true, element: <Navigate to={ROUTES.DASHBOARD} replace /> },

      // Unauthenticated area.
      {
        element: <AuthLayout />,
        children: [{ path: ROUTES.LOGIN, element: <LoginPage /> }],
      },

      // Operational area. A session guard wraps this branch once
      // authentication lands, so protection is structural rather than
      // repeated per route.
      {
        element: <AppLayout />,
        children: [
          { path: ROUTES.DASHBOARD, element: <DashboardPage /> },
          { path: ROUTES.SETTINGS, element: <RestaurantSettingsPage /> },
          { path: ROUTES.MENU, element: <MenuManagementPage /> },
          { path: ROUTES.DATABASE, element: <DatabaseStatusPage /> },
        ],
      },

      { path: '*', element: <NotFoundPage /> },
    ],
  },
];

/**
 * `createHashRouter`, not `createBrowserRouter`.
 *
 * A packaged Electron renderer is loaded from `file://`, where the History API
 * has no server to resolve a deep path against — `createBrowserRouter` produces
 * a blank screen on reload or on any direct navigation. Hash routing keeps the
 * entire route in the fragment, so it resolves identically under `file://` and
 * under the dev server.
 */
export const router = createHashRouter([...routes]);
