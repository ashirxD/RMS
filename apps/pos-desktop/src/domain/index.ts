/**
 * The domain layer.
 *
 * Pure: no I/O, no Electron, no React, no SQL. That is what makes it safe to
 * import from BOTH the privileged main process and the sandboxed renderer — the
 * UI needs `Money.format()` to display a price, and the services need the same
 * type to calculate one.
 *
 * Every model keeps its state in `#private` fields. This is load-bearing, not
 * stylistic: it makes the classes structurally incompatible with their wire
 * DTOs, so returning a domain object from an IPC handler is a compile error
 * rather than a value that silently loses its prototype in the structured clone
 * and reaches the till as `{}`.
 *
 * Planned extraction: this becomes `@rms/domain` in Sprint 4, when the backend
 * needs the same rules. Because it has no dependencies beyond `@rms/shared-*`,
 * that is a mechanical move.
 */

export { Money } from './money/money';
export type { TaxSplit } from './money/money';
export { mulDiv, ROUNDING_MODES } from './money/rounding';
export type { RoundingMode } from './money/rounding';

export { Category } from './menu/category';
export { MenuItem, QUANTITY_SCALE } from './menu/menu-item';

export { RestaurantSettings } from './settings/restaurant-settings';
export { TaxSetting } from './settings/tax-setting';
export { ServiceChargeSetting } from './settings/service-charge-setting';

export { ALL_PERMISSIONS, isPermission, PERMISSIONS, SYSTEM_ROLE_CODES } from './user/permissions';
export type { Permission, SystemRoleCode } from './user/permissions';
export { Role } from './user/role';
export { User } from './user/user';
