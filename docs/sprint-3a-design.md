# Sprint 3A — Restaurant Master Data: Design

How Sprint 3A extends Sprint 2, why every module exists, and how the future
Order Engine, Kitchen Display, waiter tablets and Reports will consume what it
produces.

This document is written **before** the implementation, in the same spirit as
[sprint-2-design.md](sprint-2-design.md): the architecture is decided and
justified here, reviewed, and only then built. Sprint 1 and Sprint 2 are
frozen — nothing below renames a table, changes a folder, or rewrites a
service. Every change is additive: new columns on existing tables, new methods
on existing ports, new files following the shape of the ones already there.

---

## 1. The headline finding

Sprint 3A's brief asks for eight modules: Restaurant Information, Tax
Configuration, Service Charge Configuration, Printer Management, User
Management, Category Management, Menu Management, System Settings.

Before writing any of it, the existing code was audited module by module. The
result changes the shape of this sprint:

> **Sprint 2 already built the schema, and most of the domain layer, for all
> eight modules.** `restaurant_settings`, `tax_settings`,
> `service_charge_settings`, `categories`, `menu_items`, `printers`,
> `users`, `roles` and `system_settings` all exist today, with domain classes
> for most of them. What Sprint 2 deliberately left unfinished is the
> **application-service and IPC surface above the repository layer** — the
> part a UI actually calls.

Concretely, today:

| Module                       | Schema                | Domain model | Repository          | Service (create/update) | IPC     | UI                             |
| ---------------------------- | --------------------- | ------------ | ------------------- | ----------------------- | ------- | ------------------------------ |
| Restaurant Information       | ✅                    | ✅           | ✅                  | ✅ (update only)        | ✅      | ✅ (needs new fields)          |
| Tax Configuration            | ✅                    | ✅           | ✅ (insert/update)  | ❌ none                 | ❌ none | Read-only table only           |
| Service Charge Configuration | ✅ (needs 1 column)   | ✅           | ✅ (insert/update)  | ❌ none                 | ❌ none | Read-only table only           |
| Printer Management           | ✅ (needs 4 columns)  | ❌ **none**  | ⚠️ list/insert only | ❌ none                 | ❌ none | ❌ none                        |
| User Management              | ✅ (needs 1 column)   | ✅           | ⚠️ create/read only | ❌ none                 | ❌ none | ❌ none                        |
| Category Management          | ✅ (needs 3 columns)  | ✅           | ✅ full CRUD        | ✅ full                 | ✅ full | ⚠️ create/delete only, no edit |
| Menu Management              | ✅ (needs 6 columns)  | ✅           | ✅ full CRUD        | ✅ full                 | ✅ full | ✅ working, needs new fields   |
| System Settings              | ✅ (generic KV store) | n/a          | ✅ full CRUD        | ❌ no typed service     | ❌ none | ❌ none                        |

So this sprint is **not** "design eight schemas and build eight screens." It
is: widen six tables with columns Sprint 2 didn't yet need, finish four
repository ports that were deliberately left minimal, write the services and
IPC channels that were never built, and build the screens. The database
design work is 80% done; the gaps are concentrated in the service/IPC layer
and in the UI.

---

## 2. What the incumbent system's screenshots confirm

The client shared screenshots of their current software (a Windows POS/
accounting product called iFace). Per the brief, these are read for **business
functionality to preserve**, not for visual design — the old UI (toolbar
ribbons, red/orange buttons, Windows Forms dialogs) is explicitly not being
copied. What they confirm, field by field:

- **Item setup has both Cost Price and Sale Price** as distinct fields, an
  image loader, a Barcode field distinct from Item Code, a Size dropdown, and
  a "Rcp. Layer" selector — a per-item routing choice that determines which
  physical station a ticket prints to. This is exactly "Kitchen Printer per
  item" from the brief, and confirms it is a real, currently-used workflow,
  not a speculative addition.
- **The sale screen has Discount, GST and D.Charges (delivery charges) as
  top-level fields**, plus Dine In / Take Away / Delivery buttons and Cash /
  Credit Card / House Use payment buttons. Sprint 2's tax/service-charge
  model (per-row rate, inclusive/exclusive, scoped to `dine_in` /
  `takeaway` / `delivery` / `all`) is already a **more rigorous** version of
  this — the old system enters GST as a manually-typed override per invoice;
  Sprint 2's model computes it from configured rates. No schema change is
  needed here, only a UI to manage the rates that already exist.
- **The POS screen's left panel is a grid of category/item buttons with
  photos** — confirms the Category and Menu Management image/colour
  requirements are for a real touch-grid, not decoration.
- **A branch selector appears on every screen** ("Second Wife"). The old
  system runs multiple branches from one shared install. This project's
  architecture deliberately does the opposite: one SQLite database per till,
  one till per branch, because a branch-switching dropdown implies a shared
  database a till can be cut off from — which violates the "must work with
  the network down" constraint ADR 0002 exists to satisfy. Multi-branch here
  means **multiple installs, reconciled later by the Sprint 4 sync backend**,
  not a dropdown. `restaurant_settings` stays a singleton per till; "Branch
  Name" becomes a field on that one row (see §5).
- **The Reports menu is enormous** — stock, purchasing, supplier ledgers,
  wastage, CGS, P&L, balance sheet. This is a full accounting/inventory
  system. It confirms, by omission, that Sprint 3A's boundary is correct:
  none of that is in the brief, and none of it is built here. Cost Price is
  being added to `menu_items` specifically because it is the one input a
  future CGS/margin report needs that master data must capture now — not
  because Sprint 3A is building inventory.
- **"Day Close" / "Open Day"** on the status bar is a shift/till-session
  concept feeding the closing statement. That belongs to the Order Engine
  (Sprint 3B), not master data — noted here so it isn't lost, not built now.

---

## 3. New infrastructure this sprint must add: image storage

Six new columns across four tables are file paths (`logo_path` on
`restaurant_settings`; `image_path` on `categories` and `menu_items`). Nothing
in Sprint 1 or 2 handles a file upload — there is no precedent to extend, so
this is a genuinely new piece of plumbing and is called out for review rather
than silently decided.

**The constraint:** the renderer is sandboxed and cannot touch the filesystem
(§2 of architecture.md). The CSP's `img-src` is `'self' data:` — no `file:`,
deliberately, since trusting `file:` wholesale would extend trust to every
document on the machine (the same reasoning `renderer-trust.ts` already
applies to the app's own renderer document).

**Decision:** a new `services/media/` domain, main-process only:

- `media.service.ts` — `saveImage(input: { dataUri: string; kind: 'logo' | 'category' | 'menu-item' }): { path: string; dataUri: string }`. Decodes the data URI, validates it is actually an image (magic-byte sniff, not just the declared MIME type) and under a size ceiling (documented, not silently truncated), writes it to `<dataDir>/media/<kind>/<uuidv7>.<ext>`, and returns the stored relative path plus the data URI back for the renderer's immediate use — no round-trip needed to preview what was just uploaded.
- `readImageDataUri(path): string | null` — used server-side so DTOs can carry a ready-to-render `logoDataUri` / `imageDataUri` field alongside the stored path, meaning `getSnapshot()` / `getMenu()` responses are display-ready and no page needs a second IPC call per image.
- The renderer picks a file via a new `media:pick-image` channel that opens Electron's native `dialog.showOpenDialog` (main-process API, filtered to image extensions) and returns the picked file already read and base64-encoded — the renderer never receives a filesystem path, only bytes.
- Images are stored on disk, not as SQLite blobs, for the same reason backups are `VACUUM INTO`-based and not stored in-row: keeping the transactional database small keeps `VACUUM`, backup and integrity-check times bounded as the estate of photos grows.
- This directory is added to the same non-roamed data directory Sprint 2
  chose (`%LOCALAPPDATA%\...\data`, §9 of sprint-2-design.md) — media is
  restaurant data, and belongs wherever the database backup story already
  covers.

This is the one part of this document that is new ground rather than
extending an established pattern, so it is flagged explicitly for sign-off
rather than assumed.

---

## 4. Schema: migration `0002`

**Zero new tables.** Every module maps onto a table Sprint 2 already created.
This migration only widens six of them. One migration, not eight — splitting
by module would buy nothing (migrations are all-or-nothing per sprint anyway,
and forward-only means there is no partial-rollback story to preserve by
separating them), and one file makes the sprint's full schema diff reviewable
in one place, the same way `0001-initial-schema.ts` reads as the whole
Sprint 2 schema in one place.

```sql
/* --- Restaurant settings: branding, contact, business status ----------- */
ALTER TABLE restaurant_settings ADD COLUMN branch_name     TEXT;
ALTER TABLE restaurant_settings ADD COLUMN logo_path       TEXT;
ALTER TABLE restaurant_settings ADD COLUMN whatsapp_number TEXT;
ALTER TABLE restaurant_settings ADD COLUMN ntn             TEXT;
ALTER TABLE restaurant_settings ADD COLUMN is_active INTEGER NOT NULL DEFAULT 1
  CHECK (is_active IN (0, 1));

/* --- Service charges: flat fees alongside percentage rates -------------- */
ALTER TABLE service_charge_settings ADD COLUMN fixed_amount_minor INTEGER
  CHECK (fixed_amount_minor IS NULL OR fixed_amount_minor >= 0);

/* --- Categories: the touch-grid needs a picture and an icon -------------- */
ALTER TABLE categories ADD COLUMN image_path TEXT;
ALTER TABLE categories ADD COLUMN icon       TEXT;
ALTER TABLE categories ADD COLUMN is_visible INTEGER NOT NULL DEFAULT 1
  CHECK (is_visible IN (0, 1));

/* --- Menu items: cost, barcode, image, featured flag, size, kitchen routing */
ALTER TABLE menu_items ADD COLUMN barcode TEXT COLLATE NOCASE
  CHECK (barcode IS NULL OR length(trim(barcode)) > 0);
ALTER TABLE menu_items ADD COLUMN cost_price_minor INTEGER
  CHECK (cost_price_minor IS NULL OR cost_price_minor >= 0);
ALTER TABLE menu_items ADD COLUMN image_path TEXT;
ALTER TABLE menu_items ADD COLUMN is_featured INTEGER NOT NULL DEFAULT 0
  CHECK (is_featured IN (0, 1));
ALTER TABLE menu_items ADD COLUMN size TEXT;
ALTER TABLE menu_items ADD COLUMN kitchen_printer_id TEXT
  REFERENCES printers (id) ON UPDATE CASCADE ON DELETE RESTRICT;

-- Same reasoning as ux_menu_items_sku: partial, so a soft-deleted item
-- releases its barcode, and NULL (no barcode yet) stays repeatable.
CREATE UNIQUE INDEX ux_menu_items_barcode
  ON menu_items (barcode) WHERE deleted_at IS NULL AND barcode IS NOT NULL;
-- FK child index, same reasoning as ix_menu_items_tax.
CREATE INDEX ix_menu_items_kitchen_printer ON menu_items (kitchen_printer_id);

/* --- Printers: location label, cut/drawer behaviour, copy count ---------- */
ALTER TABLE printers ADD COLUMN location TEXT;
ALTER TABLE printers ADD COLUMN auto_cut INTEGER NOT NULL DEFAULT 1
  CHECK (auto_cut IN (0, 1));
ALTER TABLE printers ADD COLUMN cash_drawer_pulse INTEGER NOT NULL DEFAULT 0
  CHECK (cash_drawer_pulse IN (0, 1));
ALTER TABLE printers ADD COLUMN copies INTEGER NOT NULL DEFAULT 1
  CHECK (copies BETWEEN 1 AND 9);

/* --- Users: the name shown on screen vs. the legal/full name ------------ */
ALTER TABLE users ADD COLUMN display_name TEXT;
```

Twenty columns, two indexes, zero new tables, one migration. No
`preStatements` / `foreignKeys: 'off'` needed — every change is additive
(`ADD COLUMN`, nullable or constant-defaulted, new indexes), never a column
type change or constraint tightening, so the SQLite "no `ALTER COLUMN`"
escape hatch from `migration.ts` isn't needed here.

**Why each column, briefly** (columns not already justified in §2):

- `restaurant_settings.is_active` — an owner-facing "we are currently
  trading" toggle. It has no enforcement point yet (there is no order-taking
  screen to gate), same as `printers.is_active = false` in the Sprint 2 seed
  being "inactive until Sprint 3 selects a real device" — data captured now,
  consumed later.
- `service_charge_settings.fixed_amount_minor` — the brief asks for both
  "Percentage" and "Fixed Amount." Rather than two mutually-exclusive tables,
  one nullable column: `ServiceChargeSetting.chargeOn()` prefers
  `fixedAmountMinor` when set, else falls back to the existing `ratePpm`
  calculation. A delivery fee is usually a flat Rs. 150; a service charge is
  usually 10%. Same row shape serves both.
- `categories.is_visible`, distinct from `is_active` — `is_active` is the
  admin lifecycle flag (soft-delete-adjacent: "this category still exists in
  configuration"); `is_visible` is "show this on the till's grid right now."
  A seasonal category can be configured and kept but hidden without touching
  its lifecycle state. No consumer reads it yet (same "future" pattern as
  `parent_id` in Sprint 2), but it is real schema, not speculative — the
  brief explicitly lists Visibility as distinct from Status.
- `menu_items.kitchen_printer_id` references `printers.id`, not a role
  string, for the same reason `tax_setting_id` references `tax_settings.id`
  and not `code`: a restaurant with two kitchen printers needs to route
  specific items to a specific physical device, not just to "the kitchen
  role" in the abstract. `ON DELETE RESTRICT` matches every other FK in this
  schema — printers are soft-deactivated (`is_active`), never hard-deleted,
  so the restrict never fires in practice; it exists as a guard against a
  future hard-delete path being added carelessly.
- `printers.copies` bounded `1..9` — a sanity ceiling against a fat-fingered
  entry printing fifty receipts, not a business requirement; cheap to
  loosen later if a real use case needs more.

**Ripple this migration requires** (mechanical, per the pattern
`EXPECTED_COLUMNS` → `rows.ts` → `mappers.ts` → domain class → DTO already
establishes for every existing column):

1. `database/schema.ts` — add the 20 columns to `EXPECTED_COLUMNS` for the
   six affected tables, so the startup health check catches a mapper/schema
   divergence at boot rather than at the point of sale (exactly why this
   list exists per its own doc comment).
2. `database/rows.ts` — extend the six Zod row schemas.
3. `database/mappers.ts` — extend the six `toXDto` functions.
4. Domain classes (`restaurant-settings.ts`, `service-charge-setting.ts`,
   `category.ts`, `menu-item.ts`) — new fields, and for
   `service-charge-setting.ts`, the `chargeOn()` fixed-vs-percentage branch.
   `printers` and `users` need domain classes created (see §5) with the new
   fields included from the start.
5. `packages/shared-types` DTOs (`RestaurantSettingsDto`,
   `ServiceChargeSettingDto`, `CategoryDto`, `MenuItemDto`, plus new
   `PrinterDto`, `UserDto`) — new fields.
6. IPC handler Zod schemas — new fields validated on the way in.

---

## 5. Domain and repository completion, module by module

### 5.1 Tax Configuration

No schema change. `TaxSettingRepository` already has `findAll` / `findById` /
`findByCode` / `insert` / `update`. What's missing is purely the service
layer:

- `SettingsService.createTaxSetting(input: CreateTaxSettingInput): TaxSettingDto` — validates via `TaxSetting.create()` (already enforces `0 ≤ ratePpm ≤ 1_000_000` and a non-empty code), checks `findByCode` for a duplicate before insert (friendlier than surfacing the unique-index violation as a generic `DB_CONSTRAINT_VIOLATION`), inserts inside a transaction.
- `SettingsService.updateTaxSetting(input: UpdateTaxSettingInput): TaxSettingDto` — loads existing via a new `requireTaxSetting(id)` (→ `SETTINGS_TAX_NOT_FOUND`), rebuilds, updates.
- No delete. A tax rate applied to historical sales must never disappear from that history — deactivate via `isActive: false` in an update, exactly the pattern `tax_settings` already uses and the pattern Sprint 2's design doc explicitly records for this table (§10 of sprint-2-design.md: "order lines must snapshot the applied tax rate... reporting must never join back to live `tax_settings`").
- "Enable/disable GST" from the brief is `isActive` on the tax row the
  restaurant treats as its GST rate — no new top-level flag. A restaurant
  with GST disabled simply has no active tax row of `scope: 'all'`.
  "Multiple tax profiles" is already the model (`tax_settings` is multi-row
  today, seeded with `STD` and `ZERO`) — Sprint 3A adds the UI to manage more
  of them, not a schema change.

### 5.2 Service Charge Configuration

One column added (§4). Mirrors §5.1 exactly: `createServiceCharge` /
`updateServiceCharge` on `SettingsService`, `requireServiceCharge(id)` (new
— the port itself needs `findById` added, since currently it only has
`findAll`/`insert`/`update`), no delete, deactivate via `isActive`.

### 5.3 Printer Management

The largest repository gap. Today `PrinterRepository` has only `findAll`,
`findDefaultForRole`, `insert`, `count` — no `findById`, no `update`, and
(per its own doc comment) **no domain model exists yet**. This sprint adds:

- `domain/printer/printer.ts` — new `Printer` class, same shape as
  `MenuItem`/`Category`: private state, `static create()` validating
  `paperWidthMm > 0`, `charactersPerLine > 0`, `copies` in range, and that
  `role` / `connectionType` are members of the existing
  `PRINTER_ROLES` / `PRINTER_CONNECTION_TYPES` const objects; a `toDto()`.
- `PrinterRepository` gains `findById(id)` and `update(record)`. No hard
  delete, matching every other master-data table — `is_active` is the
  removal mechanism.
- A **new `PrinterService`** (`services/printer/printer.service.ts` — note
  this reuses the folder Sprint 1 reserved with a README for the byte-level
  transport service; this sprint's service is the _configuration_ half, not
  the transport half, and they coexist the same way `receipt.service.ts`
  will sit beside `printer.service.ts` later per that README):
  `list()`, `create()`, `update()`, `setDefault(id, role)` (clears any
  existing default for that role inside the same transaction — the unique
  partial index `ux_printers_default_role` already guarantees at most one,
  the service just needs to unset the old one first rather than let the
  insert/update fail against it).
- **No Test Print in this sprint** (§9) — it is the one feature that would
  touch physical hardware I/O, which is otherwise entirely out of scope
  until the `services/printer` README's Sprint-3 transport layer (ESC/POS
  encoding, USB/serial/spooler discovery, a durable print queue) is built.

### 5.4 User Management

One column added (`display_name`). `UserRepository` today has
`findAllActive`, `findByEmployeeCode`, `findCredential`, `insert`,
`recordLogin`, `count` — no `findById`, no `update`, no deactivate, no
PIN-change. `RoleRepository` has `findAll`, `findByCode`, `insert` — no
`findById`, no `update`.

- `UserRepository` gains `findById(id)` and `update(record)` (full record,
  same pattern as menu items — display name, full name, role, active flag).
  A separate, narrow `updateCredential(userId, credential)` for PIN changes,
  kept apart from the general `update()` for the same reason
  `findCredential` is already kept apart from the general user read: PIN
  material has a smaller, auditable set of call sites.
- **Deactivate, not delete.** `users.deleted_at` already exists in the
  schema and is already filtered on (`WHERE deleted_at IS NULL`) everywhere
  — but nothing ever sets it. This sprint adds `UserRepository.deactivate(id, deactivatedAt)`. A cashier who leaves is deactivated, never deleted — their historical orders (once the Order Engine exists) must still resolve to a name.
- **`UserService`** (new): `list()`, `create()` (hashes the PIN via the
  existing `PinHasher`, checks `findByEmployeeCode` for a duplicate first),
  `update()`, `deactivate()`, `resetPin(userId, newPin)`. `RoleService` is
  deliberately **read-only** in this sprint — `list()` only. The brief's
  User Management section asks for a Role _field_ on the user (a dropdown
  over existing roles), not a "create custom roles" screen; building
  arbitrary role/permission editing now would be scope the brief didn't ask
  for and the permissions model (`permissions.ts`) doesn't yet have a UI
  concept for. Custom roles are a clean future extension of this same
  `RoleRepository` once asked for.
- Role naming is an open decision — see §9.

### 5.5 Category Management

Three columns added. Repository is already full CRUD. The gap is entirely
service input surface (`CreateCategoryInput` / `UpdateCategoryInput` gain
`imagePath`, `icon`, `isVisible`) and UI (the existing category modal only
has a Name field and there is no edit action at all today — §7).

`icon` stores an emoji character (e.g. `"🍔"`), not an icon-library class
name. The app's existing icon usage (`react-icons/fi`, Feather) is a generic
UI icon set with no food glyphs — there is no Feather "pizza" or "coffee cup."
Rather than pull in a second icon library for food-specific glyphs, an emoji
column is zero new dependencies, renders instantly at any size on a touch
button, and is how a good number of POS systems already solve exactly this.
Validated only as "at most a few grapheme clusters," not against a fixed
allow-list — a restaurant should be able to pick any emoji its menu needs.

### 5.6 Menu Management

Six columns added. Repository and service are already full CRUD; the gap is
input surface (`CreateMenuItemInput` / `UpdateMenuItemInput` gain `barcode`,
`costPriceMinor`, `imagePath`, `isFeatured`, `size`, `kitchenPrinterId`) plus
one new validation: `MenuService` gains a dependency on `PrinterRepository`
so `createItem`/`updateItem` can validate a supplied `kitchenPrinterId`
exists and has `role: 'kitchen'` — the same `assertXExists` pattern already
used for `taxSettingId` (`assertTaxExists`).

`costPriceMinor` is optional (nullable) — not every restaurant tracks food
cost, and forcing the field would block onboarding for one that doesn't.
Where it is set, it is never read into any pricing/tax calculation; it exists
purely for a future margin/CGS report, matching the client's own "CGS
Report" / "Profit & Loss Report" from the old system's Reports menu.

### 5.7 Restaurant Information

Five columns added, all part of the existing `restaurant_settings` singleton.
`UpdateRestaurantSettingsInput` and `SettingsService.updateRestaurant` extend
to carry the five new fields alongside the existing ones — no new method
needed, since this table has always been update-only (§2 of this doc).

### 5.8 System Settings

No schema change — `system_settings` is already a general key/value store
with full CRUD (`getString`/`setString`/`getNumber`/`setNumber`/
`getBoolean`/`setBoolean`/`remove`). What's missing is a **typed service**
above the raw repository (today only `database.handlers.ts` touches it
directly, for two operational keys) and a defined vocabulary of well-known
keys for the ten settings the brief lists:

| Setting                  | Key                          | Type                                               |
| ------------------------ | ---------------------------- | -------------------------------------------------- |
| Default order type       | `pos.default_order_type`     | string enum: `dine_in` \| `takeaway` \| `delivery` |
| Default payment method   | `pos.default_payment_method` | string enum: `cash` \| `card` \| `house_use`       |
| Auto print               | `printing.auto_print`        | boolean                                            |
| Ask before print         | `printing.ask_before_print`  | boolean                                            |
| Receipt copies (default) | `printing.receipt_copies`    | number                                             |
| Open cash drawer on sale | `printing.open_cash_drawer`  | boolean                                            |
| Allow discounts          | `pos.allow_discounts`        | boolean                                            |
| Allow negative inventory | `inventory.allow_negative`   | boolean                                            |
| Theme                    | `ui.theme`                   | string enum: `light` \| `dark` \| `system`         |
| Keyboard shortcuts       | `pos.keyboard_shortcuts`     | JSON: `Record<action, key>`                        |
| Language                 | `ui.language`                | string                                             |

New `SystemSettingsService` (`services/system-settings/`): `getAll()` (reads
every key above with typed defaults so a fresh install has sane values
without a seed row per key), `update(partial)` (writes only the keys
supplied, inside a transaction).

**Two of these are honestly scoped, not silently stubbed:**

- **Theme** is real, not just a stored preference with no effect: on boot,
  the renderer reads `ui.theme` and sets a `data-theme` attribute on
  `<html>`, and `global.css` gains dark-mode CSS variable overrides for the
  handful of custom properties it already defines (backgrounds, borders,
  text). This is bounded because the app already centralises its styling in
  CSS custom properties rather than scattered literal colours.
- **Language** is captured as data only — a dropdown with `en` and `ur` for
  now. Actually translating the UI is a full i18n effort (a translation
  library, extracted strings, a language-switch re-render path) that this
  sprint does not attempt; it would be dishonest to imply otherwise by
  hiding the gap. The setting exists so the _value_ is in place for when
  that work happens.
- **Keyboard shortcuts** and **allow negative inventory** are pure data
  capture with no live consumer yet, for the same reason `printers.is_active
= false` shipped in Sprint 2 before any print service existed: there is no
  order-taking screen yet to bind a shortcut to or an inventory ledger yet to
  refuse a negative count against. Sprint 3B and the eventual inventory
  module are the consumers.

---

## 6. New error codes

Following the existing `SYSTEM_*` / `IPC_*` / `DB_*` / `DOMAIN_*` /
`SETTINGS_*` / `MENU_*` grouping convention in `error-codes.ts`:

```
SETTINGS_TAX_NOT_FOUND
SETTINGS_SERVICE_CHARGE_NOT_FOUND
PRINTER_NOT_FOUND
PRINTER_INVALID
USER_NOT_FOUND
USER_INVALID
USER_EMPLOYEE_CODE_TAKEN
ROLE_NOT_FOUND
```

No new code for barcode/SKU uniqueness collisions — the existing precedent
(SKU collisions today surface as the generic, operator-safe
`DB_CONSTRAINT_VIOLATION`, with no dedicated `MENU_SKU_TAKEN`) is followed
for barcode too, for consistency.

---

## 7. IPC contract additions

Following the five-step recipe in `development.md` exactly (contract →
channel constant → bridge → handler → client), roughly 17 new channels:

| Domain            | New channels                                                                                 |
| ----------------- | -------------------------------------------------------------------------------------------- |
| `settings`        | `create-tax-setting`, `update-tax-setting`, `create-service-charge`, `update-service-charge` |
| `printer`         | `list`, `create`, `update`, `set-default`                                                    |
| `user`            | `list`, `create`, `update`, `deactivate`, `reset-pin`                                        |
| `role`            | `list`                                                                                       |
| `system-settings` | `get-all`, `update`                                                                          |
| `media`           | `pick-image`                                                                                 |

Three existing channels are **extended**, not replaced — `updateRestaurant`,
`createCategory`/`updateCategory`, `createItem`/`updateItem` gain new
optional fields in their existing request types. No breaking change to a
channel already in production use (there is none yet, but the discipline is
the same one already documented: extend, never redefine, a shipped contract
entry).

---

## 8. UI plan

Every new screen reuses exactly what's already established (`PageHeader`,
`react-bootstrap` Card/Form/Modal/Table, `useRemoteResource` for anything
with a mutation, Feather icons, the `Card.Header as="h2" className="h6
mb-0"` section convention) — no new UI pattern is introduced except where
the brief requires one (the image picker, the touch colour/emoji picker for
categories).

| Page                             | Route                       | Notes                                                                                                                                                                                                             |
| -------------------------------- | --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Restaurant Settings _(extended)_ | `/settings` (existing)      | Add branch name, logo picker, WhatsApp, NTN, business-status switch to the existing Identity/Address cards.                                                                                                       |
| Tax & Service Charges _(new)_    | `/settings/tax-and-charges` | List + create/edit modal for each, mirroring the Menu Management category-card layout. Replaces the current read-only tables on the Settings page (which link here).                                              |
| Printer Management _(new)_       | `/printers`                 | Card-per-printer or table, create/edit modal with connection-type-conditional fields (host/port only shown when `connection_type = network`), "Set as default" action. No Test Print this sprint (§9).            |
| User Management _(new)_          | `/users`                    | Table with role/status columns, create/edit modal (PIN field only on create; a separate "Reset PIN" action on existing users), deactivate action (no delete).                                                     |
| Menu Management _(extended)_     | `/menu` (existing)          | Category modal gains image/icon/colour/visibility; category cards gain an Edit action (currently missing entirely); item modal gains barcode, cost price, image, featured toggle, size, kitchen-printer dropdown. |
| System Settings _(new)_          | `/system-settings`          | Grouped form: Order defaults, Printing, POS behaviour, Appearance (theme), Keyboard shortcuts (editable action→key table).                                                                                        |

**Navigation** (`Sidebar.tsx`): four new entries — Tax & Charges, Printers,
Users, System Settings — added to `NAVIGATION_ITEMS` alongside the existing
Dashboard/Menu/Settings/Database, using the same live-entry shape (not the
`plannedForSprint` disabled shape, since these ship this sprint).

---

## 9. Decisions confirmed

1. **Printer Test Print — configuration only this sprint.** No Test Print
   button ships in Sprint 3A; it is visibly absent, not present-but-disabled.
   It lands with the printing sprint's real transport layer (ESC/POS
   encoding, printer discovery, the durable print queue), so the button
   never fires before there's a real printer service behind it.

2. **Role naming — keep existing codes, relabel two, add two.** `owner` and
   `manager`'s `code` values are unchanged (they're referenced in seed data
   and elsewhere), but their display `name` becomes "Admin" and
   "Supervisor" respectively, matching the brief's wording without
   disturbing any code-based lookup. Two new system roles are added:
   `waiter` and `kitchen_staff`. Waiter gets order-adjacent permissions once
   the Order Engine exists to grant them against; Kitchen Staff gets none of
   the current 13 permissions (all 13 are order/payment/menu/settings/user/
   report/database-centric — none fit a kitchen role) until the Kitchen
   Display sprint defines what a kitchen permission even is. The seeded
   five system roles for Sprint 3A are therefore:

   | `code`          | Display name  | Permissions                                               |
   | --------------- | ------------- | --------------------------------------------------------- |
   | `owner`         | Admin         | unchanged — all 13                                        |
   | `manager`       | Supervisor    | unchanged                                                 |
   | `cashier`       | Cashier       | unchanged                                                 |
   | `waiter`        | Waiter        | none yet — order permissions arrive with Sprint 3B        |
   | `kitchen_staff` | Kitchen Staff | none yet — kitchen permissions arrive with the KDS sprint |

   Since no production database exists yet, this is a seed-data change
   (`database/seed/initial-data.ts`), not a data migration — existing
   developer databases pick it up on their next fresh seed, consistent with
   §5.8 of sprint-2-design.md's seeding mechanics (seed only ever runs once,
   against an empty database).

---

## 10. How this data gets consumed later

**Order Engine (Sprint 3B).** Reads the full settings snapshot
(restaurant/tax/service-charge), the live menu (categories + items with
`kitchenPrinterId`, `isFeatured`, `size`), and the default printer per role —
all of it exactly the shape already returned by `SettingsService.getSnapshot()`
and `MenuService.getMenu()` today, just with more fields. `PrinterService`
gives it a resolved default receipt printer to hand to the (still
Sprint-3-reserved) transport layer. System Settings' `pos.default_order_type`
/ `pos.default_payment_method` / `pos.allow_discounts` seed the new-sale
screen's defaults instead of hardcoding them, directly satisfying "no
hardcoded values anywhere."

**Kitchen Display.** Runs on a separate machine, consumes `@rms/shared-types`
only (per architecture.md §10) — never this till's SQLite file. It needs to
know which items route to which kitchen station: `menu_items.kitchenPrinterId`
joined against `printers` where `role = 'kitchen'` is exactly that routing
table, plus `preparationSeconds` (already in Sprint 2) for prep-time display.

**Waiter tablets.** Share the same DTOs, so an order built on a tablet is
byte-compatible with one built on the till — this is the entire reason
`@rms/shared-types` exists (architecture.md §3). User PINs and roles (this
sprint) are what let a waiter authenticate on a tablet with the same
credentials issued here, once the sign-in flow itself is built.

**Reports (later sprint).** Category/menu structure feeds item- and
category-wise sales breakdowns (the client's own "Daily Sale Detail" and
"Sale Summary Report"); `costPriceMinor` feeds a margin/CGS report (their
"CGS Report" / "Profit & Loss Report"); and — critically, per Sprint 2's own
design doc — reports must read the **tax rate and inclusivity snapshotted on
each historical order line**, never join back to live `tax_settings`, so
editing a rate here never rewrites the tax on a sale from six months ago.

**Extensibility this sprint deliberately leaves open:** `service_charge_settings.fixedAmountMinor` generalises to any future flat fee; `printers.connection_type = 'network'` already anticipates LAN printers Sprint 3A doesn't need to configure differently; `categories.parentId` (Sprint 2) plus this sprint's `isVisible` anticipates a POS grid that can nest and temporarily hide categories without touching admin configuration; a `tenantId` column and multi-branch reconciliation remain exactly the Sprint 4 sync-backend addition architecture.md §10 already describes, untouched by this sprint's single-till-singleton model.

---

## 11. Explicit non-goals for Sprint 3A

Stated so scope creep in either direction is visible:

- No inventory, purchasing, supplier ledgers, or stock levels (the old
  system's `Re-Order` field and entire Purchase/Stock report family).
- No accounting/chart-of-accounts (`Item A/C` in the old item form).
- No recipe/formulation/BOM mapping (explicitly "future" per the brief).
- No real order-taking, no cart, no shift/day-close (Sprint 3B).
- No real receipt printing — ESC/POS byte encoding, print queue, printer
  discovery, or Test Print (`services/printer` and `services/receipt`
  READMEs, Sprint 3B).
- No multi-branch dropdown / shared database across tills — one till, one
  `restaurant_settings` row, reconciled later by Sprint 4 sync.
- No custom role/permission editor — the five roles are system-defined this
  sprint (§5.4).
- No UI language switching — `ui.language` is captured, not wired to a
  translation pipeline.
- No forced-PIN-change-on-first-login flow — Sprint 2's seed data comment
  already flags this as a Sprint-3 sign-in-flow concern, and sign-in itself
  isn't built yet (`LoginPage` is still the Sprint 1 placeholder).

---

## 12. Staged build order

Once this document is approved, implementation proceeds in dependency order
— each stage touches a shared, cross-cutting file (`composition-root.ts`,
`contract.ts`, `channels.ts`, `error-codes.ts`, `Sidebar.tsx`,
`router.tsx`) that later stages build on, so stages are sequential even
though work within a stage can fan out:

1. **Foundation** — migration `0002`; `EXPECTED_COLUMNS`/rows/mappers ripple;
   shared-types DTOs and error codes; the `media` service.
2. **Domain + repositories** — `Printer` and `User`/`Role` domain
   completions; the repository method gaps closed (`findById`/`update`
   across printers, users, roles, service charges).
3. **Services + IPC** — the new/extended services (`PrinterService`,
   `UserService`, `RoleService` read-only, `SystemSettingsService`,
   `SettingsService` tax/service-charge methods, `MenuService`
   kitchen-printer validation), wired through `composition-root.ts` and
   `register-handlers.ts`, contract entries added, clients added to
   `services/container.ts`.
4. **UI** — the six pages/extensions in §8, nav entries, routes.

Each stage is independently verifiable with `pnpm verify` before the next
begins, matching the existing "format check + lint + typecheck" gate.

---

Once you've reviewed this — particularly §3 (image storage, the one genuinely
new piece of infrastructure) — implementation starts at Stage 1.
