# Sprint 2 — Local Data Foundation: Design

How Sprint 2 extends Sprint 1, and why every decision was made.

This document is written **before** the implementation, and was revised after an
adversarial design review that produced 40 findings (7 blockers). Where a
decision changed as a result, the original and the reason are recorded — the
rejected option is the valuable part.

---

## 1. How Sprint 2 extends Sprint 1

Sprint 1 is frozen. Sprint 2 adds **only** to the extension points Sprint 1
designed for.

```
Sprint 1 left this                        Sprint 2 fills it
────────────────────────────────────────  ─────────────────────────────────────
composition-root.ts  "Sprint 2 adds the   SQLite connection, repositories and
  SQLite connection here"                 services wired here
repositories/README  ports only, empty    9 repository ports
database/README      planned structure    migrations, mappers, adapters
services/sqlite/     README only          connection, migration, backup, health
services/settings/   README only          SettingsService + SettingsClient
ipc/contract.ts      1 channel            +11 channels
error-codes.ts       "future sprints      DB_*, SETTINGS_*, MENU_*, DOMAIN_*
                     add ... DB_*"
Logger port          console adapter only file transport (Sprint 1 deferred it
                                          to Sprint 2 explicitly)
```

**Nothing in Sprint 1 is redesigned.** One Sprint 1 file receives a genuine
correction rather than an extension — `electron/main/index.ts` — and §9 explains
why that is a production defect rather than a preference.

### The one new layer

Sprint 1 had UI → services → repositories → adapters. Sprint 2 inserts a
**domain layer** beneath the services:

```
Renderer:  components → hooks → *.client.ts → IPC client
                                    ↕ contextBridge
Main:      IPC router → *.service.ts → repository ports → SQLite adapters
                             ↓
                        domain/  ← NEW: Money, MenuItem, Category, Settings, User
                        (pure, no I/O, no framework, no Electron)
```

`src/domain/` is pure and therefore importable from **both** processes. It is
deliberately _not_ added to the privileged ESLint globs: a value object with no
I/O is safe in a sandboxed renderer, and the renderer needs `Money.format()` to
display a price.

---

## 2. Architectural decisions

### 2.1 The whole database stack is synchronous — enforced by types

This is the single most important decision in the sprint.

Sprint 1 holds **one** `better-sqlite3` connection for the process lifetime, and
Sprint 1's IPC router registers an `async` `ipcMain.handle` callback per channel
with no serialisation. Electron dispatches concurrent `invoke`s freely.

If the transaction wrapper had the instinctive promise-shaped API
`run<T>(work: () => Promise<T>): Promise<T>`, this happens:

1. Renderer fires `settings:update-restaurant` and `menu:create-item` in one tick.
2. Handler A enters `run()`, emits `BEGIN` on the shared connection, and awaits.
3. While A is suspended, the event loop runs handler B, whose `INSERT` executes
   **inside A's open transaction**. B resolves `ok(...)`; the UI shows success.
4. A hits a validation failure and `ROLLBACK`s — **erasing B's committed write.**

Nothing in the type system, the router, or the repository ports prevents it. And
`better-sqlite3` rejects a `db.transaction()` function that returns a promise, so
the async abstraction cannot even be built on the driver's own primitive.

**Decision.** Every repository method, every transaction, and every service on
the startup path is synchronous. The abstraction is typed to make the mistake
impossible:

```ts
withTransaction<T>(fn: () => T extends Promise<unknown> ? never : T): T
```

Sprint 1's own `services/sqlite/README.md` already argued for this — "no
accidental `await` interleaving two writes". Sprint 2 makes it enforceable.
Sprint 1's `SystemService.getAppInfo(): AppInfo` already proves the router
accepts a synchronous handler.

### 2.2 `BEGIN IMMEDIATE`, never deferred

`db.transaction(fn)` in better-sqlite3 issues `BEGIN` — i.e. **DEFERRED**. A
deferred transaction takes a read snapshot on its first `SELECT` and only tries
to upgrade to a write lock on its first mutation. If another connection
committed in between, SQLite returns `SQLITE_BUSY_SNAPSHOT` **immediately and
the busy handler is not invoked** — the 5-second `busy_timeout` does not apply.

Read-then-write composition across repositories is exactly that shape. So the
abstraction exposes only `.immediate()`; a caller cannot obtain a deferred
transaction.

### 2.3 Domain classes must not cross IPC — enforced by `#private` fields

Electron's structured clone does **not** throw on a class instance. It copies
own enumerable properties and silently drops the prototype.

TypeScript is structural, so a `Money` with public `amountMinor` / `currency`
fields is assignable to `MoneyDto`. A handler that forgets `.toDto()` compiles,
lints clean, crosses IPC, and works — until someone tightens encapsulation to
`#amountMinor` with prototype getters, at which point every price clones to `{}`
and the till renders `NaN` with no error anywhere.

**Decision.** `Money` stores state in genuine `#private` fields from day one.
That makes it _structurally incompatible_ with `MoneyDto`, so a missing
`.toDto()` is a **compile error** — not a runtime surprise. Plain DTO records
live in `@rms/shared-types`; behaviour-bearing objects live in `src/domain/`.

This is why the DTO/domain split is not duplication: it is the process boundary
made visible.

### 2.4 Row data is an untrusted boundary

Sprint 1's architecture doc enumerates three places untyped data enters the
system: environment variables, IPC payloads, and (later) backend responses. A
SQLite row is a **fourth**, and it was unguarded.

`better-sqlite3` returns `unknown`. With `no-explicit-any` and the whole
`no-unsafe-*` family at error level, the only way a mapper compiles is a bare
`as MenuItemRow` assertion — an unchecked claim that the schema and the mapper
agree. Rename a column in migration 0002, forget the mapper, and
`Money.of(undefined)` produces a `NaN` price that reaches receipts. `tsc` is
satisfied; the app boots green and fails at the point of sale.

**Decision.** One Zod row schema per table, colocated in `src/database/rows/`,
parsed on every startup-load path. A mapper/schema divergence trips the
refuse-to-start path instead of surfacing mid-service.

### 2.5 Migrations and seed data live in `src/database/`, not `src/services/`

Sprint 1's privileged ESLint glob and `tsconfig.node.json` both key on
`src/services/**/*.service.ts` — **only** that suffix is privileged.

A file at `src/services/sqlite/migrations/0001-initial.ts` would therefore be
linted with `globals.browser`, be absent from the "authoritative list of files
that run with Node privileges", be _inside_ `tsconfig.web.json`'s program — and
`import { createHash } from 'node:crypto'` would fail `tsc -p tsconfig.web.json`
with TS2307, breaking half of `pnpm typecheck`. It would also stay
renderer-importable, since the renderer's blocked patterns cover `**/database/**`
and `**/*.service` but not `services/<x>/migrations/`.

**Decision.** Migrations, schema constants, row schemas, mappers and seed data
all live under `src/database/**` — already privileged, already in the Node
tsconfig, already excluded from the web tsconfig. Widening the glob to
`src/services/**/*.ts` was rejected: it would drag every `*.client.ts` into the
privileged zone and invert Sprint 1's renderer-facade rule.

**Rule for future sprints:** `src/services/**` contains only `*.service.ts` and
`*.client.ts`. Any other Node-touching file belongs in `src/database/`,
`src/repositories/`, `src/ipc/main/` or `src/electron/`.

### 2.6 The startup seam

`createAppContainer()` is synchronous, returns `AppContainer`, and is called
_before_ `app.whenReady()`. Running migrations inside it would either force it
to return a promise — changing a Sprint 1 signature — or run migrations before
Electron is ready.

**Decision.** `createAppContainer()` stays synchronous and purely
_constructive_. A separate `bootstrapDatabase(container)` runs from `index.ts`
between `await app.whenReady()` and `mainWindow.open()`. Additive, keeps the
container signature intact, and gives the fatal path a working dialog.

---

## 3. Why each table exists

Eleven tables. Every one earns its place.

| Table                     | Why it exists                                                                                                                                                                                                                                                            |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `migrations`              | Schema version bookkeeping. Created by the migrator itself, so it cannot be migrated — see §6 for how it is still evolvable.                                                                                                                                             |
| `roles`                   | Permissions are per-role, not per-user; a restaurant reassigns staff constantly. `is_system` protects built-in roles from deletion.                                                                                                                                      |
| `users`                   | Who is on shift. `employee_code` is what they type at the till; `pin_hash`+`pin_salt` because a commercial product cannot store a PIN in plaintext even in a sprint that is not about auth.                                                                              |
| `restaurant_settings`     | Owner-facing business identity: name, address, tax registration, currency, locale, timezone, receipt header/footer. **Exactly one row**, enforced by the schema.                                                                                                         |
| `tax_settings`            | Multiple concurrent rates are the norm (standard/reduced/zero, or state+city+district). Separate rows so a rate can be added without a migration.                                                                                                                        |
| `service_charge_settings` | Multi-row, not a singleton: real restaurants levy a service charge _and_ a delivery fee _and_ a packaging charge, each with different applicability. `is_taxable` because in many jurisdictions the service charge is itself taxed.                                      |
| `categories`              | Menu structure, self-referencing for sub-categories (Drinks → Hot Drinks). `color_hex` and `sort_order` exist because the POS grid is a touch interface, and button layout is data, not code.                                                                            |
| `menu_items`              | What is sold. `is_available` (86'd today) is deliberately distinct from `is_active` (on the menu at all) — a real POS distinction that is painful to retrofit.                                                                                                           |
| `printers`                | A restaurant has several: receipt at the till, kitchen, bar, label. Sprint 3 needs this configured _before_ it can print, and the config is per-site, so it is data.                                                                                                     |
| `system_settings`         | Technical key/value: till number, last backup timestamp, clean-shutdown flag, feature flags, Sprint 4 sync watermarks. **Distinct from `restaurant_settings`** — that is owner-facing business config an owner edits; this is operational state the application manages. |

### Why the schema rules are what they are

**Every table is `STRICT`.** Without it, SQLite's oldest quirk applies:
`PRIMARY KEY` implies `NOT NULL` only for `INTEGER PRIMARY KEY`, `WITHOUT
ROWID`, or `STRICT` tables. Every table here is keyed `id TEXT PRIMARY KEY`
(UUIDv7), so **one mapper bug passing `undefined` would create unlimited
NULL-id rows** that no `WHERE id = ?` finds and no `UNIQUE` rejects.
`STRICT` also rejects a float or a string into an `INTEGER` money column — the
core invariant of ADR 0005, which the schema otherwise would not enforce at all.

**Every boolean is `NOT NULL`.** A SQLite `CHECK` fails only on FALSE; `NULL`
evaluates to `NULL` and passes. Without `NOT NULL`, `CHECK (is_active IN (0,1))`
still admits `NULL`, and both `WHERE is_active = 1` and `WHERE is_active = 0`
omit that row — an item that is neither on nor off the menu.

**The singleton is `id TEXT PRIMARY KEY` + `singleton_guard INTEGER NOT NULL
DEFAULT 1 UNIQUE CHECK (singleton_guard = 1)`.** The `NOT NULL` is essential:
`UNIQUE` permits unlimited NULLs, so without it the "singleton" accepts any
number of rows and the till loads a different currency depending on rowid order.
Verified working with `NOT NULL` present.

**Tax rates are `rate_ppm INTEGER`, not basis points.** Basis points can only
express whole multiples of 0.01%. New York City's combined rate is **8.875%**
(4% state + 4.5% city + 0.375% MCTD); California district taxes come in 0.125%
increments giving very common rates like 8.375%. Basis points force a choice
between 8.87% and 8.88% — on $10,000 daily net that is $2.50/day against a filed
return, growing forever. Parts-per-million (88750 ppm = 8.875%) represents every
real-world rate exactly. This is a stored-column decision; discovering it after
tills ship means a data migration on unattended customer machines.

**No inline `UNIQUE` on `sku` or `employee_code`.** An inline `UNIQUE` creates a
full index over _every_ row including soft-deleted ones — so deleting `COKE330`
and re-creating it fails, while the conflicting row is invisible in a UI that
filters `deleted_at IS NULL`. Restaurants reissue employee codes constantly.
Replaced with **partial unique indexes** scoped `WHERE deleted_at IS NULL`.
Inline `UNIQUE` also creates an `sqlite_autoindex_*` that no statement can drop.

**Codes use `COLLATE NOCASE`.** SQLite's default is `BINARY`, so a barcode
scanner emitting uppercase misses an item keyed in lowercase.

**Indexes on every FK child column.** SQLite auto-indexes the _parent_ side of a
foreign key, never the child. Without them `SELECT * FROM menu_items WHERE
category_id = ?` — the core menu-grid query — is a full scan, and every
`PRAGMA foreign_key_check` at startup repeats that scan per FK per parent row.

**`menu_items` references `tax_settings(id)`, not `code`.** A FK to a non-PK
`UNIQUE` column is legal and works, but `code` is a mutable business key with no
`ON UPDATE` action, so renaming a tax code becomes impossible through the UI.

**Soft delete does not bypass referential integrity.** `ON DELETE RESTRICT`
fires only on hard deletes, which by design never happen — so soft-deleting a
category leaves its items sellable while invisible, and `foreign_key_check`
reports the database as healthy. Enforced in the service layer inside the
transaction, plus an explicit "live child of soft-deleted parent" query in the
health check.

---

## 4. Repository responsibilities

**Ports** (`src/repositories/`) are interfaces in domain vocabulary.
**Adapters** (`src/database/repositories/`) are the only code that writes SQL.

| Port                           | Owns                                                               |
| ------------------------------ | ------------------------------------------------------------------ |
| `RoleRepository`               | Roles and their permission sets                                    |
| `UserRepository`               | Staff, lookup by employee code, active-only listing                |
| `RestaurantSettingsRepository` | The singleton settings row; `find()` returns `null` before seeding |
| `TaxSettingRepository`         | Tax rates, active-only listing ordered for display                 |
| `ServiceChargeRepository`      | Service charges and their applicability                            |
| `CategoryRepository`           | Category tree, ordered, soft-delete aware                          |
| `MenuItemRepository`           | Items by category, by SKU, availability toggling                   |
| `PrinterRepository`            | Printer configuration, default-per-role resolution                 |
| `SystemSettingRepository`      | Typed key/value access                                             |

**Rules, inherited from Sprint 1's `repositories/README.md`:**

1. **Interfaces only** in `src/repositories/`. Implementations in `src/database/`.
2. **Domain vocabulary** — `findActiveByCategory(categoryId)`, never
   `query(sql, params)`. A method that leaks SQL has leaked the adapter.
3. **No transaction control.** A repository participates in a transaction the
   service opened; it never opens its own. This is why the transaction helper
   lives in `services/sqlite/`, not in `repositories/`.
4. **Return domain objects, not rows.** Mapping is the adapter's job.
5. **Synchronous.** See §2.1.

One clarification Sprint 1 left ambiguous: `services/sqlite/README.md` says it is
"the only place permitted to import the driver", while repositories obviously
need it. Resolved as: **`services/sqlite` owns opening and configuring the
connection; `src/database` receives the handle by injection and is the only
place that writes SQL.**

---

## 5. Migration strategy

**Forward-only. Numbered. Immutable once shipped. One transaction each.**
DDL in SQLite _is_ transactional — verified, a `ROLLBACK` removes a created
table — so a failed migration leaves the previous schema intact.

### Migration shape

```ts
interface Migration {
  readonly version: number;
  readonly name: string;
  readonly preStatements?: readonly string[]; // outside the transaction
  readonly statements: readonly string[]; // inside the transaction
  readonly postStatements?: readonly string[]; // outside the transaction
  readonly foreignKeys?: 'off'; // toggled outside the transaction
}
```

TypeScript modules rather than `.sql` files — the main process is bundled into
`out/main/index.js` and packaged inside `app.asar`, so reading loose `.sql`
files at runtime is fragile.

**Why `preStatements` / `postStatements` / `foreignKeys` exist even though 0001
does not use them.** SQLite has no `ALTER COLUMN`. Changing a column type,
tightening a `CHECK`, or dropping a `UNIQUE` requires the documented 12-step
table rebuild, whose first step is `PRAGMA foreign_keys=OFF` **outside** any
transaction — the pragma is a silent no-op while a transaction is pending, and
`VACUUM` raises `cannot VACUUM from within a transaction`. A statements-only
format cannot express the first corrective migration this schema will ever need.
Adding the escape hatch costs nothing now and is impossible to retrofit.

After any `foreignKeys: 'off'` migration the engine runs `PRAGMA
foreign_key_check` and aborts on any row — the rebuild procedure is unsafe
without it.

### Bookkeeping is inside the migration's transaction

`BEGIN IMMEDIATE` → statements → `INSERT INTO migrations` → `COMMIT`. One
transaction, no exceptions. Tills lose power — that is why ADR 0002 chose
`synchronous=FULL`. A power cut between the DDL commit and a separate
bookkeeping write would leave the schema at version 7 with the table saying 6,
and the next boot would re-run 7 into `table already exists`.

### Checksums detect drift, but never brick a till

Checksum is SHA-256 over **whitespace-normalised** statements. Prettier and
esbuild were tested and preserve string literals byte-for-byte — but this repo's
own `.editorconfig` sets `trim_trailing_whitespace = true` with
`editor.formatOnSave`, and VS Code applies that textually across the whole
document, including inside template literals. A developer fixing a typo would
silently change the hash of an already-shipped migration.

**A source-checksum mismatch is a logged warning and a `degraded` health status
— never a startup refusal.** A shipped migration that was edited is a
developer bug; it must not close a restaurant.

### Ordering, gaps and downgrades

- Apply any migration whose version is **not in the applied set**, ascending.
  Log a warning on out-of-order arrival; do not refuse. Refusing on a gap in the
  _shipped_ array turns a numbering mistake or a last-minute cut into a fleet
  outage, and breaks ordinary branch merges. Rails and Django both behave this
  way.
- **Refuse** when the database's max applied version exceeds the newest version
  the binary knows — an older install must not touch a newer database. Each
  applied row records `app_version`, so the dialog can say _"This database was
  written by RMS 1.4.2. Install 1.4.2 or newer"_ rather than quoting a number
  the operator cannot map to anything.
- The downgrade check runs on a read-only connection **before** `journal_mode=WAL`
  is applied, because WAL mode is persistent in the file.

### The `migrations` table is itself evolvable

It is created outside the migration system, so `CREATE TABLE IF NOT EXISTS` is a
no-op on every existing database — meaning a new column would exist on fresh
installs and be missing on upgrades, and the migrator's own `INSERT` would fail
on healthy databases. An idempotent bootstrap step probes
`pragma_table_info('migrations')` and `ALTER TABLE ... ADD COLUMN`s anything
missing. All plausibly-needed columns are included up front.

---

## 6. Backup strategy

`VACUUM INTO` — verified to produce an integrity-clean, defragmented copy that
**includes WAL content**, and verified to be rejected inside a transaction.

### What the review changed

The original filename `rms-<UTC-ISO>.db` is **invalid on NTFS** — an ISO-8601
timestamp contains `:`, which Win32 reserves for alternate data streams. Since
the pre-migration backup is the entire recovery story, that defect meant either
the app could never migrate, or every till migrated with no snapshot.

Final design:

- **Filename** `rms-20260802T112631339Z-premigration-0007.db` — filename-safe,
  millisecond precision (two backups in the same second would otherwise collide,
  and `VACUUM INTO` errors if the destination exists), purpose-tagged.
- **Verify before trusting.** Open the copy read-only, run `PRAGMA quick_check`
  and `SELECT max(version) FROM migrations`. An unverified copy is not a backup.
- **Prune only after** the new backup exists and verifies. Pruning first can
  delete the last good snapshot and then fail to create a replacement.
- **Pre-flight free disk space** against the current database size.
- **Never evict the last known-good backup**, and never let a corrupt database's
  backups evict good ones — retention keeps the most recent _verified_ copies.
- **Gate migration on backup success.** Refuse to migrate unbacked.
- **Location:** outside the installation directory, in a data directory that is
  **not roamed** — see §9.
- **Restore is implemented, not implied.** `RestoreService` swaps the file back
  and **deletes the stale `-wal` and `-shm` sidecars first**, or SQLite replays
  the old WAL onto the restored database and corrupts it.

Backups on the same physical disk protect against logical corruption and bad
migrations, not disk failure. The directory is configurable so a site can point
it at a USB stick or share — and the design says so rather than implying more
protection than it delivers.

---

## 7. Health checks

| Check                                                                    | Notes                                                                                                                                                                                                                                    |
| ------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `quick_check`                                                            | **Every startup.**                                                                                                                                                                                                                       |
| `integrity_check`                                                        | Only after an unclean shutdown, or on operator request. It reads and verifies every page; on a till a year into service that is a multi-second fully-blocking call at open-of-shift. A clean-shutdown flag in `system_settings` decides. |
| `foreign_key_check`                                                      | Every startup.                                                                                                                                                                                                                           |
| Expected tables **and columns**                                          | `PRAGMA table_info` per table — catches a mapper/schema divergence at boot rather than at the point of sale.                                                                                                                             |
| Orphaned live children                                                   | Explicit queries for "live row whose parent is soft-deleted" — `foreign_key_check` provably cannot see this.                                                                                                                             |
| Schema version, WAL size, free disk, last backup age, elapsed check time | Recording elapsed time makes a degrading disk visible as a trend before it becomes `DB_CORRUPTED`.                                                                                                                                       |

Status is a three-value enum: `healthy` / `degraded` / `unhealthy`.

---

## 8. Error handling

New codes follow the documented grouping and add three groups:
`DB_*`, `SETTINGS_*`, `MENU_*`, `DOMAIN_*`.

**A `SqliteError` never reaches the renderer.** `src/database/sqlite-error.ts`
maps driver codes (`SQLITE_CONSTRAINT_UNIQUE`, `SQLITE_BUSY`, `SQLITE_CORRUPT`,
`SQLITE_READONLY`, `SQLITE_FULL`, `SQLITE_CANTOPEN`) to an `AppError` with a
**fixed, operator-safe message**, passing the driver error only as
`options.cause` — which `toSerialized()` never reads.

This closes a real hole: Sprint 1's `toSerializedError` sanitises _unknown_
throwables precisely so paths and SQL cannot leak, but an `AppError`
short-circuits that path and passes `message` through verbatim to `ErrorPage`,
which renders it in a `<pre>`. `new AppError(DB_OPEN_FAILED, err.message)` would
print `C:\Users\<owner>\AppData\...` onto the till screen, and
`UNIQUE constraint failed: menu_items.sku` would print the schema.

**Rule:** an `AppError` message is UI copy — never an interpolated path, SQL
string, row value or driver message. `details` may carry only structured,
non-sensitive data, never an `Error`.

---

## 9. The one Sprint 1 file that changes, and why

`apps/pos-desktop/src/electron/main/index.ts`.

Sprint 1 promised the connection is "closed in `dispose()` after a WAL
checkpoint". But `dispose()` is reachable only from `app.on('before-quit')`, and
**every failure path bypasses it**:

- `const container = createAppContainer()` is scoped to the `try`, so the
  `catch` cannot name it.
- `registerAppLifecycle(container)` runs _after_ construction, so if database
  bootstrap throws, the `before-quit` hook was never installed at all.
- `reportFatalStartupError` calls `app.exit(1)`, which Electron documents as
  exiting immediately **without** emitting `before-quit`.

So on the one path where the database is most likely to be in a questionable
state, the process dies with the connection open, no checkpoint, and stray
`-wal`/`-shm` files holding a Windows file lock that a support engineer copying
the database will trip over.

**Change:** hoist `container` to `let container: AppContainer | undefined`, call
`container?.dispose()` on the fatal path, and add the `bootstrapDatabase` seam.
This is a correction to a latent defect, not a redesign — exactly the "serious
production-level issue" exception.

### Where the data lives

`app.getPath('userData')` resolves to `%APPDATA%` — the **Roaming** profile.
Roaming profiles and OneDrive/folder redirection sync that directory, and
syncing a live SQLite file is a well-known corruption source; on a redirected
UNC path `PRAGMA journal_mode=WAL` silently returns `delete` because WAL
requires a `-shm` shared-memory file that SMB cannot provide.

**Decision.** The data directory is `%LOCALAPPDATA%\Restaurant RMS POS\data` on
Windows (never roamed), falling back to `userData` elsewhere, overridable via
`RMS_DATA_DIR` so a deployment can point it at a dedicated drive. Startup
**asserts** that `journal_mode` actually came back as `wal` and that
`foreign_keys` is `1` — neither pragma throws on failure, and `journal_mode`
returns the mode actually in effect rather than raising.

---

## 10. How this prepares Sprint 3 (Order Engine)

Sprint 3 adds `orders`, `order_lines`, `payments` and a print queue. Every hard
part is already solved:

| Sprint 3 needs                | Sprint 2 delivered                                                                                                                                      |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Exact money arithmetic        | `Money` with one audited `mulDiv` primitive, explicit rounding modes, and a sum-preserving `allocate()` for splitting a bill or a discount across lines |
| Correct tax on every line     | `extractInclusive` that guarantees `net + tax === gross` by construction, and `rate_ppm` that can represent the actual rate                             |
| Atomic multi-table writes     | `withTransaction` on `BEGIN IMMEDIATE`, synchronous and typed against interleaving                                                                      |
| Menu and prices               | `MenuService` + `MenuItemRepository` returning domain objects                                                                                           |
| Tax and service charge policy | `SettingsService` with the rates already loaded and validated at startup                                                                                |
| Order IDs generated offline   | UUIDv7 via `createId()`, time-ordered for the Sprint 4 outbox                                                                                           |
| A place to put order tables   | A migration engine that can add them, with a pre-migration backup and a real restore path                                                               |
| Printer selection             | `printers` already configured per role                                                                                                                  |
| Durable print queue           | The same transaction and repository patterns                                                                                                            |

Two rules recorded now, because they are cheap to state and expensive to
retrofit:

1. **Order lines must snapshot the applied tax rate and inclusivity at sale
   time.** Reporting must never join back to live `tax_settings` — editing a
   rate would otherwise silently rewrite the tax on historical sales.
2. **Totals are computed by the service and persisted, never trusted from the
   renderer.** The UI computes them for display; the service computes them for
   the record.

### Deliberately still absent

| Not done             | Why                                                                                                                                                                                           |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Order/payment tables | Sprint 3. Sprint 2 is the foundation only.                                                                                                                                                    |
| Authentication       | The `users`/`roles` tables and PIN hashing exist; the sign-in flow does not.                                                                                                                  |
| Scheduled backups    | The service is designed for it (`BackupReason`, retention, verification); the scheduler is Sprint 3.                                                                                          |
| Test runner          | This repo has none. Several review findings want the migration-checksum lockfile and `Money` property tests in CI. Flagged, not silently added — it is outside the scope set for this sprint. |
| Temporal tax rates   | `valid_from`/`valid_to` has no consumer until order lines exist. The load-bearing half (FK to immutable `id`, documented snapshot rule) is in.                                                |
