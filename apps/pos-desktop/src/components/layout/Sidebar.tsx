import type { ReactElement } from 'react';
import { Badge, Nav } from 'react-bootstrap';
import type { IconType } from 'react-icons';
import { FiClipboard, FiGrid, FiPrinter, FiSettings } from 'react-icons/fi';
import { NavLink } from 'react-router';

import { PLANNED_ROUTES, ROUTES } from '@/routes/paths';

interface NavigationItem {
  readonly label: string;
  readonly to: string;
  readonly icon: IconType;
  /** Rendered but not navigable until the owning sprint lands. */
  readonly plannedForSprint?: number;
}

/**
 * Declared as data rather than as markup so that permissions filtering
 * (`items.filter(canAccess)`) drops in without restructuring the component.
 */
const NAVIGATION_ITEMS: readonly NavigationItem[] = [
  { label: 'Dashboard', to: ROUTES.DASHBOARD, icon: FiGrid },
  { label: 'Orders', to: PLANNED_ROUTES.ORDERS, icon: FiClipboard, plannedForSprint: 2 },
  { label: 'Receipts', to: PLANNED_ROUTES.RECEIPTS, icon: FiPrinter, plannedForSprint: 3 },
  { label: 'Settings', to: PLANNED_ROUTES.SETTINGS, icon: FiSettings, plannedForSprint: 4 },
];

export function Sidebar(): ReactElement {
  return (
    <Nav as="nav" className="app-sidebar" aria-label="Primary">
      <ul className="app-sidebar__list">
        {NAVIGATION_ITEMS.map(({ label, to, icon: Icon, plannedForSprint }) => (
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
