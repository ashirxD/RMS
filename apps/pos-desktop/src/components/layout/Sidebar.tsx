import type { ReactElement } from 'react';
import { Badge, Nav } from 'react-bootstrap';
import type { IconType } from 'react-icons';
import {
  FiClipboard,
  FiDatabase,
  FiGrid,
  FiList,
  FiPercent,
  FiPrinter,
  FiSettings,
  FiSliders,
  FiUsers,
} from 'react-icons/fi';
import { NavLink } from 'react-router';

import { PERMISSIONS, type Permission } from '@/domain/user/permissions';
import { usePermissionCheck } from '@/hooks/use-permission';
import { PLANNED_ROUTES, ROUTES } from '@/routes/paths';

interface NavigationItem {
  readonly label: string;
  readonly to: string;
  readonly icon: IconType;
  /** Rendered but not navigable until the owning sprint lands. */
  readonly plannedForSprint?: number;
  /**
   * Hidden from operators without this grant. Omitted means every operator
   * sees the entry — the dashboard is the landing screen, so gating it would
   * leave a signed-in cashier with nowhere to go.
   */
  readonly permission?: Permission;
}

/**
 * Declared as data rather than as markup so that permissions filtering is a
 * `filter` rather than a restructuring — which is exactly what it turned out
 * to be.
 */
const NAVIGATION_ITEMS: readonly NavigationItem[] = [
  { label: 'Dashboard', to: ROUTES.DASHBOARD, icon: FiGrid },
  { label: 'Menu', to: ROUTES.MENU, icon: FiList, permission: PERMISSIONS.MENU_MANAGE },
  {
    label: 'Settings',
    to: ROUTES.SETTINGS,
    icon: FiSettings,
    permission: PERMISSIONS.SETTINGS_MANAGE,
  },
  {
    label: 'Tax & Charges',
    to: ROUTES.SETTINGS_TAX_AND_CHARGES,
    icon: FiPercent,
    permission: PERMISSIONS.SETTINGS_MANAGE,
  },
  {
    label: 'System',
    to: ROUTES.SETTINGS_SYSTEM,
    icon: FiSliders,
    permission: PERMISSIONS.SETTINGS_MANAGE,
  },
  {
    label: 'Printers',
    to: ROUTES.PRINTERS,
    icon: FiPrinter,
    permission: PERMISSIONS.SETTINGS_MANAGE,
  },
  {
    label: 'Staff',
    to: ROUTES.USERS,
    icon: FiUsers,
    permission: PERMISSIONS.USER_MANAGE,
  },
  {
    label: 'Database',
    to: ROUTES.DATABASE,
    icon: FiDatabase,
    permission: PERMISSIONS.DATABASE_MANAGE,
  },
  {
    label: 'Orders',
    to: PLANNED_ROUTES.ORDERS,
    icon: FiClipboard,
    plannedForSprint: 3,
    permission: PERMISSIONS.ORDER_CREATE,
  },
  {
    label: 'Receipts',
    to: PLANNED_ROUTES.RECEIPTS,
    icon: FiPrinter,
    plannedForSprint: 3,
    permission: PERMISSIONS.RECEIPT_REPRINT,
  },
];

export function Sidebar(): ReactElement {
  const canAccess = usePermissionCheck();

  /*
   * Hidden, not disabled.
   *
   * A disabled entry advertises a screen the operator cannot open and invites
   * them to ask why — which is the right treatment for `plannedForSprint`
   * ("coming later") and the wrong one for a permission ("not yours"). While
   * `AUTH_ENABLED` is false this filter removes nothing.
   */
  const visibleItems = NAVIGATION_ITEMS.filter((item) => canAccess(item.permission));

  return (
    <Nav as="nav" className="app-sidebar" aria-label="Primary">
      <ul className="app-sidebar__list">
        {visibleItems.map(({ label, to, icon: Icon, plannedForSprint }) => (
          <li key={to}>
            {plannedForSprint === undefined ? (
              <NavLink
                to={to}
                className={({ isActive }) =>
                  `app-sidebar__link${isActive ? ' app-sidebar__link--active' : ''}`
                }
              >
                <Icon aria-hidden size={18} />
                <span>{label}</span>
              </NavLink>
            ) : (
              <span
                className="app-sidebar__link app-sidebar__link--disabled"
                aria-disabled="true"
                title={`Available in Sprint ${String(plannedForSprint)}`}
              >
                <Icon aria-hidden size={18} />
                <span>{label}</span>
                <Badge bg="secondary" className="ms-auto">
                  Soon
                </Badge>
              </span>
            )}
          </li>
        ))}
      </ul>
    </Nav>
  );
}
