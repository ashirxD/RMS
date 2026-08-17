/**
 * Every navigable location in the application.
 *
 * Route strings are referenced through this map and never typed inline. A
 * mistyped literal in a `<Navigate to="/dashbaord" />` is invisible until a
 * cashier hits it; a mistyped `ROUTES.DASHBAORD` fails to compile.
 */
export const ROUTES = {
  ROOT: '/',
  LOGIN: '/login',
  DASHBOARD: '/dashboard',
  SETTINGS: '/settings',
  /** Tax rates and service charges. A sibling of `/settings`, not a child —
   *  `RestaurantSettingsPage` renders no `<Outlet>`, so nesting would not show. */
  SETTINGS_TAX_AND_CHARGES: '/settings/tax-and-charges',
  MENU: '/menu',
  DATABASE: '/database',
} as const;

export type RoutePath = (typeof ROUTES)[keyof typeof ROUTES];

/**
 * Routes reserved for later sprints.
 *
 * Kept separate from {@link ROUTES} so the navigation shell can render them as
 * disabled entries without them being reachable targets.
 */
export const PLANNED_ROUTES = {
  ORDERS: '/orders',
  RECEIPTS: '/receipts',
} as const;
