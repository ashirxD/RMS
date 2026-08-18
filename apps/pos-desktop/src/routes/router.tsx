import { createHashRouter, Navigate, type RouteObject } from 'react-router';

import { RequireAuth } from '@/components/layout/RequireAuth';
import { AppLayout } from '@/layouts/AppLayout';
import { AuthLayout } from '@/layouts/AuthLayout';
import { RootLayout } from '@/layouts/RootLayout';
import { DashboardPage } from '@/pages/DashboardPage';
import { DatabaseStatusPage } from '@/pages/DatabaseStatusPage';
import { ErrorPage } from '@/pages/ErrorPage';
import { LoginPage } from '@/pages/LoginPage';
import { MenuManagementPage } from '@/pages/MenuManagementPage';
import { NotFoundPage } from '@/pages/NotFoundPage';
import { PrinterManagementPage } from '@/pages/PrinterManagementPage';
import { RestaurantSettingsPage } from '@/pages/RestaurantSettingsPage';
import { SystemSettingsPage } from '@/pages/SystemSettingsPage';
import { TaxAndChargesPage } from '@/pages/TaxAndChargesPage';
import { UserManagementPage } from '@/pages/UserManagementPage';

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

      /*
       * Operational area.
       *
       * Three nested pathless routes, each earning its place:
       *
       *   RequireAuth — outside the shell, so a signed-out operator is
       *     redirected before the chrome renders instead of seeing it flash.
       *     Inert until `AUTH_ENABLED` is turned on.
       *
       *   AppLayout — the chrome itself.
       *
       *   The innermost, error-only route — this is the one that is easy to get
       *     wrong. An `errorElement` renders in place of *its own* route's
       *     element, so putting it on the `AppLayout` route would replace the
       *     entire shell on any page error, which is the behaviour being fixed.
       *     Placed one level down, it renders inside `AppLayout`'s `<Outlet>`:
       *     a page that throws loses the page, and the operator keeps the
       *     navigation to get somewhere else.
       */
      {
        element: <RequireAuth />,
        children: [
          {
            element: <AppLayout />,
            children: [
              {
                errorElement: <ErrorPage />,
                children: [
                  { path: ROUTES.DASHBOARD, element: <DashboardPage /> },
                  { path: ROUTES.SETTINGS, element: <RestaurantSettingsPage /> },
                  { path: ROUTES.SETTINGS_TAX_AND_CHARGES, element: <TaxAndChargesPage /> },
                  { path: ROUTES.MENU, element: <MenuManagementPage /> },
                  { path: ROUTES.SETTINGS_SYSTEM, element: <SystemSettingsPage /> },
                  { path: ROUTES.PRINTERS, element: <PrinterManagementPage /> },
                  { path: ROUTES.USERS, element: <UserManagementPage /> },
                  { path: ROUTES.DATABASE, element: <DatabaseStatusPage /> },
                ],
              },
            ],
          },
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
