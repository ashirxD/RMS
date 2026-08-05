/**
 * Table names, as constants.
 *
 * Referenced everywhere instead of string literals so a rename is a compile
 * error rather than a runtime "no such table". Also drives the health check's
 * expected-tables assertion, so the list cannot drift from what is verified.
 */
export const TABLES = {
  MIGRATIONS: 'migrations',
  ROLES: 'roles',
  USERS: 'users',
  RESTAURANT_SETTINGS: 'restaurant_settings',
  TAX_SETTINGS: 'tax_settings',
  SERVICE_CHARGE_SETTINGS: 'service_charge_settings',
  CATEGORIES: 'categories',
  MENU_ITEMS: 'menu_items',
  PRINTERS: 'printers',
  SYSTEM_SETTINGS: 'system_settings',
} as const;

export type TableName = (typeof TABLES)[keyof typeof TABLES];

/** Tables migration 0001 creates. `migrations` is excluded — the migrator owns it. */
export const APPLICATION_TABLES: readonly TableName[] = Object.freeze([
  TABLES.ROLES,
  TABLES.USERS,
  TABLES.RESTAURANT_SETTINGS,
  TABLES.TAX_SETTINGS,
  TABLES.SERVICE_CHARGE_SETTINGS,
  TABLES.CATEGORIES,
  TABLES.MENU_ITEMS,
  TABLES.PRINTERS,
  TABLES.SYSTEM_SETTINGS,
]);

/**
 * Columns the health check asserts are present, per table.
 *
 * Sprint 1's architecture doc lists three untrusted boundaries; a SQLite row is
 * a fourth. A mapper that reads `row.price_minor` after a migration renamed the
 * column produces `Money.of(undefined)` — a NaN price on a receipt — and `tsc`
 * cannot see it, because the mapper's row type is an assertion. Verifying the
 * columns at startup turns that into a refuse-to-boot instead of a wrong total
 * during service.
 */
export const EXPECTED_COLUMNS: Readonly<Record<TableName, readonly string[]>> = Object.freeze({
  [TABLES.MIGRATIONS]: ['version', 'name', 'checksum', 'applied_at', 'app_version', 'duration_ms'],
  [TABLES.ROLES]: ['id', 'code', 'name', 'permissions', 'is_system', 'created_at', 'updated_at'],
  [TABLES.USERS]: [
    'id',
    'role_id',
    'employee_code',
    'full_name',
    'pin_hash',
    'pin_salt',
    'is_active',
    'last_login_at',
    'created_at',
    'updated_at',
    'deleted_at',
    // Sprint 3A: the name shown on screen, distinct from the legal full name.
    'display_name',
  ],
  [TABLES.RESTAURANT_SETTINGS]: [
    'id',
    'singleton_guard',
    'name',
    'legal_name',
    'address_line1',
    'address_line2',
    'city',
    'postal_code',
    'country_code',
    'phone',
    'email',
    'tax_registration_number',
    'currency_code',
    'locale',
    'timezone',
    'receipt_header',
    'receipt_footer',
    'created_at',
    'updated_at',
    // Sprint 3A: branding, contact and business-status fields.
    'branch_name',
    'logo_path',
    'whatsapp_number',
    'ntn',
    'is_active',
  ],
  [TABLES.TAX_SETTINGS]: [
    'id',
    'code',
    'name',
    'rate_ppm',
    'is_inclusive',
    'scope',
    'is_active',
    'sort_order',
    'created_at',
    'updated_at',
  ],
  [TABLES.SERVICE_CHARGE_SETTINGS]: [
    'id',
    'code',
    'name',
    'rate_ppm',
    'scope',
    'is_taxable',
    'minimum_guests',
    'is_active',
    'sort_order',
    'created_at',
    'updated_at',
    // Sprint 3A: a flat fee alongside the existing percentage rate.
    'fixed_amount_minor',
  ],
  [TABLES.CATEGORIES]: [
    'id',
    'parent_id',
    'name',
    'description',
    'color_hex',
    'sort_order',
    'is_active',
    'created_at',
    'updated_at',
    'deleted_at',
    // Sprint 3A: the touch-grid needs a picture and an icon, plus a
    // show-on-the-till flag distinct from the admin is_active lifecycle flag.
    'image_path',
    'icon',
    'is_visible',
  ],
  [TABLES.MENU_ITEMS]: [
    'id',
    'category_id',
    'tax_setting_id',
    'sku',
    'name',
    'description',
    'price_minor',
    'unit_of_measure',
    'is_sold_by_weight',
    'is_available',
    'is_active',
    'preparation_seconds',
    'sort_order',
    'color_hex',
    'created_at',
    'updated_at',
    'deleted_at',
    // Sprint 3A: cost, barcode, image, featured flag, size, kitchen routing.
    'barcode',
    'cost_price_minor',
    'image_path',
    'is_featured',
    'size',
    'kitchen_printer_id',
  ],
  [TABLES.PRINTERS]: [
    'id',
    'name',
    'connection_type',
    'device_path',
    'host',
    'port',
    'role',
    'paper_width_mm',
    'characters_per_line',
    'codepage',
    'is_default',
    'is_active',
    'created_at',
    'updated_at',
    // Sprint 3A: location label, cut/drawer behaviour, copy count.
    'location',
    'auto_cut',
    'cash_drawer_pulse',
    'copies',
  ],
  [TABLES.SYSTEM_SETTINGS]: ['key', 'value', 'value_type', 'description', 'updated_at'],
});

/**
 * Parent/child pairs where a soft delete could orphan a live row.
 *
 * `ON DELETE RESTRICT` fires only on hard deletes, which this schema never
 * performs — so `PRAGMA foreign_key_check` provably cannot see a live item
 * whose category was soft-deleted, and reports the database as healthy. The
 * health check queries these explicitly instead.
 */
export const SOFT_DELETE_RELATIONS: readonly {
  readonly child: TableName;
  readonly childKey: string;
  readonly parent: TableName;
  readonly label: string;
}[] = Object.freeze([
  {
    child: TABLES.MENU_ITEMS,
    childKey: 'category_id',
    parent: TABLES.CATEGORIES,
    label: 'menu items in a deleted category',
  },
  {
    child: TABLES.CATEGORIES,
    childKey: 'parent_id',
    parent: TABLES.CATEGORIES,
    label: 'sub-categories under a deleted parent',
  },
]);

/** Well-known `system_settings` keys. */
export const SYSTEM_SETTING_KEYS = {
  /** Cleared on clean shutdown; present at boot means the last run crashed. */
  UNCLEAN_SHUTDOWN: 'runtime.unclean_shutdown',
  /** UTC ISO-8601 of the most recent verified backup. */
  LAST_BACKUP_AT: 'backup.last_at',
  /** Overrides the default backup directory. */
  BACKUP_DIRECTORY: 'backup.directory',
  /** How many verified backups to retain. */
  BACKUP_RETENTION: 'backup.retention',
  /** Identifies this till within a site. */
  TILL_NUMBER: 'device.till_number',
} as const;

export type SystemSettingKey = (typeof SYSTEM_SETTING_KEYS)[keyof typeof SYSTEM_SETTING_KEYS];
