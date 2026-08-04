import type { Migration } from './migration';

/**
 * The initial schema.
 *
 * Conventions applied to every table, each for a reason that is expensive to
 * retrofit:
 *
 * - `STRICT`. Without it, `TEXT PRIMARY KEY` does NOT imply `NOT NULL` (SQLite
 *   only enforces that for `INTEGER PRIMARY KEY`, `WITHOUT ROWID` and `STRICT`
 *   tables), so one mapper binding `undefined` would create unlimited NULL-id
 *   rows that no `WHERE id = ?` finds. `STRICT` also rejects a float or a
 *   string into an `INTEGER` money column — the core invariant of ADR 0005,
 *   which the schema would otherwise not enforce at all.
 * - `NOT NULL` on every boolean. A `CHECK` fails only on FALSE; `NULL` passes
 *   it. Without `NOT NULL`, `CHECK (is_active IN (0,1))` still admits `NULL`,
 *   and both `WHERE is_active = 1` and `WHERE is_active = 0` skip that row.
 * - Named `CREATE UNIQUE INDEX` rather than inline `UNIQUE`. An inline `UNIQUE`
 *   builds an `sqlite_autoindex_*` that no statement can drop, and it indexes
 *   soft-deleted rows too — which permanently burns a SKU or an employee code
 *   the moment it is deleted and someone tries to reuse it.
 * - Indexes on every foreign-key child column. SQLite auto-indexes the parent
 *   side only, so without these the menu-by-category query is a full scan and
 *   every startup `foreign_key_check` repeats that scan per row.
 * - `COLLATE NOCASE` on codes and SKUs. The default is `BINARY`, so a barcode
 *   scanner emitting uppercase misses an item keyed in lowercase.
 * - Rates in parts per million, not basis points. Basis points cannot express
 *   New York City's 8.875% or California's 0.125% district increments.
 * - Money as `INTEGER` minor units. Never a float.
 * - Timestamps as `TEXT` UTC ISO-8601 — unambiguous across daylight saving and
 *   lexicographically sortable.
 */
export const migration0001: Migration = {
  version: 1,
  name: 'initial-schema',
  statements: [
    /* --- Roles ----------------------------------------------------------- */
    `CREATE TABLE roles (
       id          TEXT    NOT NULL PRIMARY KEY,
       code        TEXT    NOT NULL COLLATE NOCASE,
       name        TEXT    NOT NULL,
       permissions TEXT    NOT NULL,
       is_system   INTEGER NOT NULL DEFAULT 0 CHECK (is_system IN (0, 1)),
       created_at  TEXT    NOT NULL,
       updated_at  TEXT    NOT NULL
     ) STRICT`,
    `CREATE UNIQUE INDEX ux_roles_code ON roles (code)`,

    /* --- Users ------------------------------------------------------------ */
    `CREATE TABLE users (
       id            TEXT    NOT NULL PRIMARY KEY,
       role_id       TEXT    NOT NULL REFERENCES roles (id) ON UPDATE CASCADE ON DELETE RESTRICT,
       employee_code TEXT    NOT NULL COLLATE NOCASE,
       full_name     TEXT    NOT NULL,
       pin_hash      TEXT    NOT NULL,
       pin_salt      TEXT    NOT NULL,
       is_active     INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
       last_login_at TEXT,
       created_at    TEXT    NOT NULL,
       updated_at    TEXT    NOT NULL,
       deleted_at    TEXT
     ) STRICT`,
    `CREATE UNIQUE INDEX ux_users_employee_code
       ON users (employee_code) WHERE deleted_at IS NULL`,
    `CREATE INDEX ix_users_role ON users (role_id)`,

    /* --- Restaurant settings (exactly one row) ---------------------------- */
    `CREATE TABLE restaurant_settings (
       id                      TEXT    NOT NULL PRIMARY KEY,
       singleton_guard         INTEGER NOT NULL DEFAULT 1 CHECK (singleton_guard = 1),
       name                    TEXT    NOT NULL,
       legal_name              TEXT,
       address_line1           TEXT,
       address_line2           TEXT,
       city                    TEXT,
       postal_code             TEXT,
       country_code            TEXT,
       phone                   TEXT,
       email                   TEXT,
       tax_registration_number TEXT,
       currency_code           TEXT    NOT NULL,
       locale                  TEXT    NOT NULL,
       timezone                TEXT    NOT NULL,
       receipt_header          TEXT,
       receipt_footer          TEXT,
       created_at              TEXT    NOT NULL,
       updated_at              TEXT    NOT NULL
     ) STRICT`,
    // NOT NULL above plus UNIQUE here is what makes this a true singleton.
    // UNIQUE alone permits unlimited NULLs, so the guard would not guard.
    `CREATE UNIQUE INDEX ux_restaurant_settings_singleton
       ON restaurant_settings (singleton_guard)`,

    /* --- Tax ------------------------------------------------------------- */
    `CREATE TABLE tax_settings (
       id           TEXT    NOT NULL PRIMARY KEY,
       code         TEXT    NOT NULL COLLATE NOCASE,
       name         TEXT    NOT NULL,
       rate_ppm     INTEGER NOT NULL CHECK (rate_ppm >= 0 AND rate_ppm <= 1000000),
       is_inclusive INTEGER NOT NULL DEFAULT 0 CHECK (is_inclusive IN (0, 1)),
       scope        TEXT    NOT NULL CHECK (scope IN ('all', 'dine_in', 'takeaway', 'delivery')),
       is_active    INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
       sort_order   INTEGER NOT NULL DEFAULT 0,
       created_at   TEXT    NOT NULL,
       updated_at   TEXT    NOT NULL
     ) STRICT`,
    `CREATE UNIQUE INDEX ux_tax_settings_code ON tax_settings (code)`,

    /* --- Service charges --------------------------------------------------- */
    `CREATE TABLE service_charge_settings (
       id             TEXT    NOT NULL PRIMARY KEY,
       code           TEXT    NOT NULL COLLATE NOCASE,
       name           TEXT    NOT NULL,
       rate_ppm       INTEGER NOT NULL CHECK (rate_ppm >= 0 AND rate_ppm <= 1000000),
       scope          TEXT    NOT NULL CHECK (scope IN ('all', 'dine_in', 'takeaway', 'delivery')),
       is_taxable     INTEGER NOT NULL DEFAULT 1 CHECK (is_taxable IN (0, 1)),
       minimum_guests INTEGER CHECK (minimum_guests IS NULL OR minimum_guests >= 1),
       is_active      INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
       sort_order     INTEGER NOT NULL DEFAULT 0,
       created_at     TEXT    NOT NULL,
       updated_at     TEXT    NOT NULL
     ) STRICT`,
    `CREATE UNIQUE INDEX ux_service_charge_settings_code ON service_charge_settings (code)`,

    /* --- Categories -------------------------------------------------------- */
    `CREATE TABLE categories (
       id          TEXT    NOT NULL PRIMARY KEY,
       parent_id   TEXT    REFERENCES categories (id) ON UPDATE CASCADE ON DELETE RESTRICT,
       name        TEXT    NOT NULL,
       description TEXT,
       color_hex   TEXT    CHECK (color_hex IS NULL OR (length(color_hex) = 7 AND substr(color_hex, 1, 1) = '#')),
       sort_order  INTEGER NOT NULL DEFAULT 0,
       is_active   INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
       created_at  TEXT    NOT NULL,
       updated_at  TEXT    NOT NULL,
       deleted_at  TEXT,
       CHECK (parent_id IS NULL OR parent_id <> id)
     ) STRICT`,
    `CREATE INDEX ix_categories_parent ON categories (parent_id)`,
    `CREATE INDEX ix_categories_live ON categories (sort_order) WHERE deleted_at IS NULL`,

    /* --- Menu items --------------------------------------------------------- */
    // tax_setting_id references the immutable id, not the mutable code: a FK to
    // a business key with no ON UPDATE action makes renaming that key
    // impossible through the UI.
    `CREATE TABLE menu_items (
       id                  TEXT    NOT NULL PRIMARY KEY,
       category_id         TEXT    NOT NULL REFERENCES categories (id) ON UPDATE CASCADE ON DELETE RESTRICT,
       tax_setting_id      TEXT    REFERENCES tax_settings (id) ON UPDATE CASCADE ON DELETE RESTRICT,
       sku                 TEXT    COLLATE NOCASE CHECK (sku IS NULL OR length(trim(sku)) > 0),
       name                TEXT    NOT NULL,
       description         TEXT,
       price_minor         INTEGER NOT NULL CHECK (price_minor >= 0),
       unit_of_measure     TEXT    NOT NULL DEFAULT 'each'
                                   CHECK (unit_of_measure IN ('each', 'gram', 'kilogram', 'millilitre', 'litre')),
       is_sold_by_weight   INTEGER NOT NULL DEFAULT 0 CHECK (is_sold_by_weight IN (0, 1)),
       is_available        INTEGER NOT NULL DEFAULT 1 CHECK (is_available IN (0, 1)),
       is_active           INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
       preparation_seconds INTEGER CHECK (preparation_seconds IS NULL OR preparation_seconds >= 0),
       sort_order          INTEGER NOT NULL DEFAULT 0,
       color_hex           TEXT    CHECK (color_hex IS NULL OR (length(color_hex) = 7 AND substr(color_hex, 1, 1) = '#')),
       created_at          TEXT    NOT NULL,
       updated_at          TEXT    NOT NULL,
       deleted_at          TEXT
     ) STRICT`,
    // Partial, so a soft-deleted item releases its SKU for reuse. The
    // sku IS NOT NULL clause keeps "item has no barcode" repeatable.
    `CREATE UNIQUE INDEX ux_menu_items_sku
       ON menu_items (sku) WHERE deleted_at IS NULL AND sku IS NOT NULL`,
    `CREATE INDEX ix_menu_items_category
       ON menu_items (category_id, sort_order) WHERE deleted_at IS NULL`,
    `CREATE INDEX ix_menu_items_tax ON menu_items (tax_setting_id)`,

    /* --- Printers ----------------------------------------------------------- */
    `CREATE TABLE printers (
       id                  TEXT    NOT NULL PRIMARY KEY,
       name                TEXT    NOT NULL,
       connection_type     TEXT    NOT NULL
                                   CHECK (connection_type IN ('usb', 'serial', 'network', 'windows_spooler')),
       device_path         TEXT,
       host                TEXT,
       port                INTEGER CHECK (port IS NULL OR (port > 0 AND port <= 65535)),
       role                TEXT    NOT NULL CHECK (role IN ('receipt', 'kitchen', 'bar', 'label')),
       paper_width_mm      INTEGER NOT NULL DEFAULT 80 CHECK (paper_width_mm > 0),
       characters_per_line INTEGER NOT NULL DEFAULT 48 CHECK (characters_per_line > 0),
       codepage            TEXT,
       is_default          INTEGER NOT NULL DEFAULT 0 CHECK (is_default IN (0, 1)),
       is_active           INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
       created_at          TEXT    NOT NULL,
       updated_at          TEXT    NOT NULL
     ) STRICT`,
    // At most one default printer per role, enforced by the database.
    `CREATE UNIQUE INDEX ux_printers_default_role ON printers (role) WHERE is_default = 1`,

    /* --- System settings ---------------------------------------------------- */
    `CREATE TABLE system_settings (
       key         TEXT NOT NULL PRIMARY KEY,
       value       TEXT NOT NULL,
       value_type  TEXT NOT NULL CHECK (value_type IN ('string', 'number', 'boolean', 'json')),
       description TEXT,
       updated_at  TEXT NOT NULL
     ) STRICT`,
  ],
};
