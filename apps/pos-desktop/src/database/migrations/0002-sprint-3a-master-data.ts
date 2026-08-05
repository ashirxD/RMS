import type { Migration } from './migration';

/**
 * Sprint 3A — Restaurant Master Data.
 *
 * Widens six tables Sprint 2 already created. Zero new tables: every module in
 * the Sprint 3A brief (restaurant info, tax, service charges, printers, users,
 * categories, menu items, system settings) maps onto a table that already
 * exists — `system_settings` needs no schema change at all, since it is already
 * a general key/value store.
 *
 * Every statement here is additive — `ADD COLUMN` (nullable, or `NOT NULL` with
 * a constant default) or `CREATE INDEX`. None of it is a column type change or
 * a constraint tightening, so the `preStatements` / `foreignKeys: 'off'` table
 * rebuild escape hatch from `migration.ts` is not needed: SQLite supports
 * `ALTER TABLE ... ADD COLUMN` directly, including one that carries a
 * `REFERENCES` clause, as long as existing rows can satisfy it — which a
 * nullable column always can.
 */
export const migration0002: Migration = {
  version: 2,
  name: 'sprint-3a-master-data',
  statements: [
    /* --- Restaurant settings: branding, contact, business status --------- */
    // branch_name is distinct from name: the old incumbent system's branch
    // selector showed this is a real concept even though this schema keeps one
    // row per till rather than a shared multi-branch database (see the Sprint
    // 3A design doc §2). logo_path / whatsapp_number / ntn are new owner-facing
    // fields the brief asks for. is_active is a "we are currently trading"
    // toggle with no enforcement point yet — same shape as printers.is_active
    // shipping in Sprint 2 before any print service existed.
    `ALTER TABLE restaurant_settings ADD COLUMN branch_name TEXT`,
    `ALTER TABLE restaurant_settings ADD COLUMN logo_path TEXT`,
    `ALTER TABLE restaurant_settings ADD COLUMN whatsapp_number TEXT`,
    `ALTER TABLE restaurant_settings ADD COLUMN ntn TEXT`,
    `ALTER TABLE restaurant_settings ADD COLUMN is_active INTEGER NOT NULL DEFAULT 1
       CHECK (is_active IN (0, 1))`,

    /* --- Service charges: a flat fee alongside the existing percentage ---- */
    // Nullable rather than a second table: a delivery fee is usually a flat
    // amount, a service charge is usually a percentage, and one row shape
    // serves both. NULL means "use rate_ppm", matching how every other
    // optional numeric column in this schema (minimum_guests, port, ...)
    // already means "not set" rather than zero.
    `ALTER TABLE service_charge_settings ADD COLUMN fixed_amount_minor INTEGER
       CHECK (fixed_amount_minor IS NULL OR fixed_amount_minor >= 0)`,

    /* --- Categories: the touch-grid needs a picture and an icon ----------- */
    // is_visible is distinct from is_active: is_active is the admin lifecycle
    // flag (soft-delete-adjacent — "this category still exists in
    // configuration"); is_visible is "show this on the till's grid right now".
    // No consumer reads it yet — same "future" pattern as parent_id in
    // migration 0001 — but the brief lists Visibility as distinct from Status.
    `ALTER TABLE categories ADD COLUMN image_path TEXT`,
    `ALTER TABLE categories ADD COLUMN icon TEXT`,
    `ALTER TABLE categories ADD COLUMN is_visible INTEGER NOT NULL DEFAULT 1
       CHECK (is_visible IN (0, 1))`,

    /* --- Menu items: cost, barcode, image, featured flag, size, kitchen routing */
    // barcode is deliberately separate from sku (a business-assigned code) —
    // the incumbent system's item form has both. Same partial-unique-index
    // treatment as sku: a soft-deleted item releases its barcode.
    `ALTER TABLE menu_items ADD COLUMN barcode TEXT COLLATE NOCASE
       CHECK (barcode IS NULL OR length(trim(barcode)) > 0)`,
    // Distinct from price_minor (the sale price). Optional: not every
    // restaurant tracks food cost, and it is never read into any pricing or
    // tax calculation — it exists only for a future margin/CGS report.
    `ALTER TABLE menu_items ADD COLUMN cost_price_minor INTEGER
       CHECK (cost_price_minor IS NULL OR cost_price_minor >= 0)`,
    `ALTER TABLE menu_items ADD COLUMN image_path TEXT`,
    `ALTER TABLE menu_items ADD COLUMN is_featured INTEGER NOT NULL DEFAULT 0
       CHECK (is_featured IN (0, 1))`,
    `ALTER TABLE menu_items ADD COLUMN size TEXT`,
    // References printers.id, not a role string, for the same reason
    // tax_setting_id references tax_settings.id and not code: a restaurant
    // with two kitchen printers needs to route a specific item to a specific
    // physical device. ON DELETE RESTRICT matches every other FK here —
    // printers are soft-deactivated (is_active), never hard-deleted, so the
    // restrict never fires in practice; it guards against a future hard-delete
    // path being added carelessly.
    `ALTER TABLE menu_items ADD COLUMN kitchen_printer_id TEXT
       REFERENCES printers (id) ON UPDATE CASCADE ON DELETE RESTRICT`,

    // Partial, so a soft-deleted item releases its barcode, and NULL ("no
    // barcode yet") stays repeatable — same reasoning as ux_menu_items_sku.
    `CREATE UNIQUE INDEX ux_menu_items_barcode
       ON menu_items (barcode) WHERE deleted_at IS NULL AND barcode IS NOT NULL`,
    // FK child index — SQLite auto-indexes only the parent side of a foreign
    // key, same reasoning as ix_menu_items_tax.
    `CREATE INDEX ix_menu_items_kitchen_printer ON menu_items (kitchen_printer_id)`,

    /* --- Printers: location label, cut/drawer behaviour, copy count ------- */
    `ALTER TABLE printers ADD COLUMN location TEXT`,
    `ALTER TABLE printers ADD COLUMN auto_cut INTEGER NOT NULL DEFAULT 1
       CHECK (auto_cut IN (0, 1))`,
    `ALTER TABLE printers ADD COLUMN cash_drawer_pulse INTEGER NOT NULL DEFAULT 0
       CHECK (cash_drawer_pulse IN (0, 1))`,
    // Bounded 1..9 as a sanity ceiling against a fat-fingered entry printing
    // fifty receipts, not a business requirement — cheap to loosen later.
    `ALTER TABLE printers ADD COLUMN copies INTEGER NOT NULL DEFAULT 1
       CHECK (copies BETWEEN 1 AND 9)`,

    /* --- Users: the name shown on screen vs. the legal/full name --------- */
    `ALTER TABLE users ADD COLUMN display_name TEXT`,
  ],
};
