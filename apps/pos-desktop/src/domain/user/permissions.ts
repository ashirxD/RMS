/**
 * Every action the application can gate.
 *
 * Permissions are attached to a role, not a user, because restaurants reassign
 * staff constantly and per-user grants drift immediately. Stored on the role
 * row as a JSON array of these literals.
 *
 * Sprint 2 defines and seeds them; enforcement arrives with authentication.
 */
export const PERMISSIONS = {
  ORDER_CREATE: 'order:create',
  ORDER_VOID_LINE: 'order:void-line',
  ORDER_VOID: 'order:void',
  ORDER_DISCOUNT: 'order:discount',
  ORDER_REFUND: 'order:refund',
  PAYMENT_TAKE: 'payment:take',
  PAYMENT_OPEN_DRAWER: 'payment:open-drawer',
  RECEIPT_REPRINT: 'receipt:reprint',
  MENU_MANAGE: 'menu:manage',
  SETTINGS_MANAGE: 'settings:manage',
  USER_MANAGE: 'user:manage',
  REPORT_VIEW: 'report:view',
  DATABASE_MANAGE: 'database:manage',
} as const;

export type Permission = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];

export const ALL_PERMISSIONS: readonly Permission[] = Object.freeze(Object.values(PERMISSIONS));

export function isPermission(value: string): value is Permission {
  return (ALL_PERMISSIONS as readonly string[]).includes(value);
}

/** Codes for the roles the seed creates. Referenced instead of literals. */
export const SYSTEM_ROLE_CODES = {
  OWNER: 'owner',
  MANAGER: 'manager',
  CASHIER: 'cashier',
} as const;

export type SystemRoleCode = (typeof SYSTEM_ROLE_CODES)[keyof typeof SYSTEM_ROLE_CODES];
