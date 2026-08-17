# Architecture

How the Restaurant RMS platform is put together, and why each decision was made.

This document explains reasoning. For the daily workflow see
[development.md](development.md); for the record of individual decisions see
[adr/](adr/).

---

## 1. The constraint everything follows from

> A restaurant must be able to take orders and print receipts with the internet
> down, the LAN down, and the backend permanently unreachable.

This is not a resilience nicety. A till that stops working during a Friday
service costs the customer real money and loses us the account. Every
architectural choice below traces back to it.

Three consequences:

1. **SQLite on the till is the source of truth.** The cloud is a replica that
   catches up later. It is never consulted to answer "what is on this ticket?"
2. **Nothing on the order or print path may await a network call.** Not for
   validation, not for pricing, not for ticket numbering, not for publishing to
   the kitchen. Anything that needs to leave the machine is appended to a local
   outbox and drained by a background worker.
3. **Identifiers must be generated locally without coordination.** Hence UUIDv7
   (see §7).

---

## 2. Clean Architecture across the Electron process boundary

The layering brief was:

```
React UI → Application Services → Repositories → SQLite / Printer / Cloud
```

That is correct, but in Electron there is a hard, OS-enforced boundary in the
middle of it. The renderer is a sandboxed Chromium process with no Node access —
deliberately, because that is what makes the application safe. So the real shape
is:

```
┌─ RENDERER (sandboxed) ────────────────────────────────────┐
│  Components         components/ pages/ layouts/           │
│      ↓                                                    │
│  Hooks              hooks/                                │
│      ↓                                                    │
│  Renderer services  services/<domain>/<domain>.client.ts  │
│      ↓                                                    │
│  IPC client         ipc/renderer/                         │
└──────────────────────────┬────────────────────────────────┘
                     contextBridge
┌──────────────────────────┴────────────────────────────────┐
│  Preload bridge     electron/preload/                     │
│      ↓                                                    │
│  IPC router         ipc/main/         (controllers)       │
│      ↓                                                    │
│  App services       services/<domain>/<domain>.service.ts │
│      ↓                                                    │
│  Repository ports   repositories/     (interfaces)        │
│      ↓                                                    │
│  Adapters           database/ · printer · sync            │
└─ MAIN PROCESS ────────────────────────────────────────────┘
```

### Why this matters more than the usual layering argument

In a typical web application, "the UI must not query the database" is a
convention enforced by review. Here it is enforced by the operating system:
with `sandbox: true` and `nodeIntegration: false`, `require('better-sqlite3')`
does not exist in the renderer. The architecture is not aspirational.

Two design rules follow:

- **IPC is the application's public API**, so it is treated like one: a typed
  contract, schema validation on every inbound payload, sender verification, and
  a `Result` envelope instead of thrown exceptions.
- **Business logic lives in the main process**, because that is where the data
  and the printer are. The renderer holds presentation state only.

### The two service kinds

Each domain has a service on both sides of the bridge:

| File                  | Process  | Contains                                                   |
| --------------------- | -------- | ---------------------------------------------------------- |
| `<domain>.service.ts` | Main     | The use case. Business rules. Depends on repository ports. |
| `<domain>.client.ts`  | Renderer | A thin facade over the bridge. No rules.                   |

`services/system/` is the worked reference implementation of the pair.

---

## 3. Why a monorepo, and why pnpm

The POS, backend, KDS, waiter app and admin panel all reason about the same
objects: an `Order`, an `OrderLine`, a `PaymentMethod`, a sync envelope. Split
across repositories, those definitions drift — and drift in a sync protocol
corrupts restaurant data.

- **One repository, one contract.** `packages/shared-types` is the sole
  definition. A breaking change to `Order` fails compilation in every consumer
  immediately, at author time.
- **pnpm** gives a content-addressed store (five apps sharing Electron and React
  cost disk once), a strict layout that prevents phantom dependencies, and the
  `workspace:*` protocol.
- **A dependency catalog** in `pnpm-workspace.yaml` pins versions that must be
  identical everywhere — TypeScript, Zod, dayjs, uuid, Zustand — so "two
  versions of Zod in one bundle" cannot happen. Zustand is catalogued for a
  sharper reason than most: two copies would mean two store registries and a
  silently split source of truth.

### Internal packages are consumed as TypeScript source

`packages/*/package.json` points `exports` directly at `./src/index.ts`.

Every consumer is a bundler or a type-checker, so raw TypeScript is exactly what
they want. This removes build-order orchestration entirely — no Turborepo or Nx
required yet, no stale `dist/`, and a cross-package edit hot-reloads instantly.
The cost is one line of Vite configuration: workspace packages are excluded from
`externalizeDepsPlugin` so they are bundled rather than `require`d.

When the backend eventually needs a published artefact, a build step is added to
that one package. Nothing else changes.

---

## 4. Why the folder structure is what it is

### Top level

`apps/` holds deployable things; `packages/` holds shared libraries. Future apps
are directories with a README and no `package.json` — an empty workspace package
would slow every `pnpm install` for no benefit, and the README carries the
design constraints the app must inherit.

### Inside `apps/pos-desktop/src`

| Folder                                              | Process  | Rationale                                                                                                                                                                                                       |
| --------------------------------------------------- | -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `electron/main`                                     | Main     | Composition root, window lifecycle, security policy, configuration, logging. Framework-facing, isolated so the shell could be replaced without touching services.                                               |
| `electron/preload`                                  | Preload  | The only file permitted to call `contextBridge`. Kept small because it is the attack surface.                                                                                                                   |
| `ipc/main`, `ipc/renderer`                          | Both     | Transport, split by side. Controllers, not logic.                                                                                                                                                               |
| `services/<domain>`                                 | Both     | Feature-based, one folder per bounded context. Everything about orders — service, rules, mapper, client — lives together, so a feature is added by creating a folder rather than by touching six layer-folders. |
| `repositories`                                      | Main     | **Interfaces only.** The inversion that makes cloud sync and testing possible.                                                                                                                                  |
| `database`                                          | Main     | The single adapter that knows SQL exists.                                                                                                                                                                       |
| `components`, `pages`, `layouts`, `hooks`, `assets` | Renderer | Conventional React layering.                                                                                                                                                                                    |
| `store`                                             | Renderer | React Context only: dependency injection, plus the session and toast providers from Shell Hardening. Not extended further.                                                                                      |
| `state`                                             | Renderer | Zustand slices — shared **client** state. Never a copy of anything SQLite owns. See [ADR 0006](adr/0006-zustand-for-renderer-shared-state.md).                                                                  |
| `config`, `routes`                                  | Renderer | Validated environment configuration; route table with no magic strings.                                                                                                                                         |
| `types`, `utils`                                    | Both     | App-local only. Anything another app would want goes to `packages/shared-*`.                                                                                                                                    |

**Feature-based, not layer-based**, inside `services/`. Layer-first directories
(`controllers/`, `models/`, `views/`) scale badly: adding one feature edits
every directory, and no directory tells you what the system does.

### Enforcement, not convention

Three mechanisms make the boundaries real:

1. **The OS.** `sandbox: true` — the renderer cannot load native modules.
2. **The type system.** `tsconfig.node.json` omits the `DOM` lib, so `document`
   in a service is a compile error. `tsconfig.web.json` omits `@types/node`, so
   `node:fs` in a component is a compile error.
3. **ESLint import zones.** A renderer file importing `electron`,
   `better-sqlite3`, `**/repositories/**`, `**/database/**` or any `*.service`
   fails the build — with a message explaining what to do instead. The reverse
   direction is blocked too: a service importing React fails.

---

## 5. The IPC contract

### One file defines every message

`packages/shared-types/src/ipc/contract.ts` maps each channel to its request and
response types. Both sides derive from it, so a mismatch is a compile error in
the main process, the preload script and the renderer simultaneously.

Channel names are exported as `IPC_CHANNELS` constants, validated against the
contract with `satisfies`. Renaming a contract key fails the constants file to
compile. No channel string is ever typed inline.

### The preload exposes named methods, not a pipe

A generic `invoke(channel, payload)` on `window.rms` would let any script in the
renderer — including one arriving through a compromised npm dependency — reach
every channel the main process registers. The bridge therefore publishes
explicit methods (`window.rms.system.getAppInfo()`), so the reachable surface is
exactly what the UI needs.

### Errors are values, not exceptions

`ipcRenderer.invoke` rejects with a string-mangled `Error` that has lost its
type, code and cause. Rejection is unusable as an error channel, so every
handler resolves with `Result<T, SerializedError>` instead:

```ts
{ ok: true,  value: T }
{ ok: false, error: { code, message, details? } }
```

Error codes are a closed union, so the UI can branch exhaustively on
`PRINTER_OFFLINE` versus `ORDER_ALREADY_PAID`, and TypeScript flags unhandled
cases when a new one is added.

Once safely inside the renderer, `unwrapIpcResult()` converts the envelope back
into a throw, because a React error boundary is the more ergonomic handler on
that side. The envelope exists to survive the boundary, not to be carried
forever.

### Cross-cutting concerns live in the router

`createIpcRouter` wraps `ipcMain.handle` with sender verification, Zod
validation, error flattening, correlation ids and timing. Handlers therefore
contain nothing but a service call. Adding rate limiting or an audit trail is a
change to one file rather than to every handler.

---

## 6. Dependency injection without a container

`electron/main/composition-root.ts` is the single place where concrete
implementations are chosen and wired. Services take their dependencies as
constructor/factory arguments and depend on interfaces (`Logger`, `Clock`,
`IOrderRepository`).

No DI container library, deliberately. Explicit injection is fully type-checked,
needs no decorators or reflection metadata, survives bundling and tree-shaking
intact, and produces stack traces that point at real code. A container's one
advantage — automatic resolution — only pays for itself at a dependency count
this application will not reach for a long time, and it can be introduced behind
that same function if it ever does.

The renderer mirrors this with `services/container.ts` plus a React context, so
components receive interfaces and never construct collaborators.

---

## 7. Data decisions made now because they are expensive later

| Decision                              | Reason                                                                                                                                                                                                                                                                                                                                                      |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **UUIDv7 primary keys**               | Six tills generate keys concurrently, offline, with no coordination — so a sequence is impossible and v4 fragments the B-tree on every insert. v7 embeds a millisecond timestamp in its high bits, so keys are globally unique _and_ time-ordered: inserts append to the right-hand edge of the index, and cloud sync gets a natural replay order for free. |
| **Money as integer minor units**      | IEEE-754 cannot represent 0.10. A 33-line ticket built from floats will not balance, and a receipt that does not add up is a compliance problem.                                                                                                                                                                                                            |
| **UTC ISO-8601 timestamps**           | Tills run across time zones and through daylight-saving transitions. Local time makes ordering ambiguous exactly when reconciliation matters. Local time is applied at render, never at rest.                                                                                                                                                               |
| **Injectable `Clock`**                | Shift boundaries, receipt timestamps and sync windows are business rules. Calling `Date.now()` inside them makes them untestable.                                                                                                                                                                                                                           |
| **`updatedAt` on every synced table** | The precondition for last-writer-wins conflict resolution. Retrofitting it onto live customer data is painful.                                                                                                                                                                                                                                              |

---

## 8. Validation at the boundaries

TypeScript disappears at runtime. Zod guards every place untyped data enters the
system:

1. **Environment variables**, at startup. A malformed value fails the launch
   with a precise message instead of surfacing as a 0% tax rate mid-service.
2. **IPC payloads**, before any handler runs.
3. **SQLite rows**, on the way out of the database (added in Sprint 2).
   `better-sqlite3` returns `unknown`, and with the `no-unsafe-*` lint family at
   error level the only way a mapper compiles is a bare `as MenuItemRow`
   assertion — an unchecked claim that the schema and the mapper still agree.
   Rename a column in a later migration, forget the mapper, and
   `Money.of(undefined)` puts a NaN price on a receipt while `tsc` stays happy.
   Row schemas live in `src/database/rows.ts` and are parsed on every
   startup-load path, so a divergence refuses the boot instead.
4. **Backend responses** (Sprint 4).

Configuration is validated once and frozen into an `AppConfig` that is injected
everywhere; no module reads `process.env` on its own.

Note the deliberate split between build-time and run-time configuration:
`VITE_*` and `MAIN_VITE_*` are inlined into the bundle and must never hold
secrets, while `RMS_*` is read from the real environment at launch so a support
engineer can raise log verbosity on a customer machine without shipping a build.

---

## 9. Security

| Control                | Setting                                                    | Why                                                                                                                                                                                |
| ---------------------- | ---------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `contextIsolation`     | `true`                                                     | Renderer and preload run in separate V8 contexts, so page script cannot reach preload internals.                                                                                   |
| `nodeIntegration`      | `false` (+ workers, + subframes)                           | No `require`, `process` or `Buffer` in page context.                                                                                                                               |
| `sandbox`              | `true`                                                     | OS-level sandbox. Turns "the UI must not touch SQLite" into a kernel guarantee. Also constrains the preload to Electron's renderer API — which is why the preload is kept minimal. |
| `webviewTag`           | `false`                                                    | `<webview>` bypasses the parent's `webPreferences`.                                                                                                                                |
| Navigation guard       | `will-navigate` blocked to anything but the renderer       | Prevents a compromised page from navigating the privileged window elsewhere.                                                                                                       |
| `setWindowOpenHandler` | Always `deny`; `https:`/`mailto:` handed to the OS browser | A popup would otherwise inherit privileges.                                                                                                                                        |
| Permission handlers    | Deny everything                                            | A POS needs no camera, microphone, geolocation or notifications.                                                                                                                   |
| IPC sender check       | Must match the one trusted renderer document               | Second line of defence at the point of privilege.                                                                                                                                  |
| CSP                    | Strict in production; relaxed only for the dev server      | Blocks remote script and data exfiltration.                                                                                                                                        |

Two details worth noting:

- **The preload is built as CommonJS.** `sandbox: true` does not support ESM
  preload scripts, so the main and preload bundles are CJS. This is why the POS
  package has no `"type": "module"`.
- **`file:` URLs are matched by document, not by scheme.** `new URL('file:///x')
.origin` is the string `"null"`, so file URLs cannot be compared as origins.
  Trusting the `file:` scheme wholesale would extend trust to every document on
  the machine, so `renderer-trust.ts` compares the decoded pathname against the
  exact `index.html` the window loads. One function serves both the navigation
  guard and the IPC sender check, so the two cannot drift apart.

---

## 10. How this scales to the remaining modules

### Kitchen Display and waiter tablets

They run on other machines and cannot read the till's SQLite file — and do not
need to. They consume `@rms/shared-types`, and the POS gains an
`OrderEventPublisher` port injected into `OrderService` at the composition root.
`OrderService` itself does not change. Transport is LAN-first with cloud
fallback, so the kitchen keeps receiving tickets when the internet is down.

Critically, publishing is an outbox append, never an await on the order path.

### Cloud synchronisation

Repository ports are the whole reason this is tractable. Sync becomes an outbox
table plus a `SyncService` that drains it; order-taking code is untouched. UUIDv7
keys mean no id reconciliation. SQLite remains the source of truth.

### Inventory and accounting

A new `services/inventory/` folder, new repositories, new contract entries.
Nothing existing is modified — and because the contract is one file, the blast
radius of any change is visible in one place.

### Multi-tenant commercial sale

A `settings` service plus a `tenantId` on synced rows. Because configuration is
schema-validated at boot, a misconfigured installation fails loudly at startup
rather than corrupting data at 8pm on a Friday.

### Replacing Electron, or shipping a web POS

`services/`, `repositories/` and the shared packages contain zero Electron
imports. Only `electron/` and `ipc/` would be rewritten.

---

## 11. Things deliberately not done in Sprint 1

Each of these is a considered omission, not an oversight.

| Not done                   | Why, and when                                                                                                                                                                                                                                                    |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `better-sqlite3` installed | Sprint 2. It is a native module requiring a rebuild against Electron's ABI; adding an unused compile step to every `pnpm install` today buys nothing. The packaging side (`asarUnpack`, `npmRebuild`, a `rebuild:native` script) is already configured.          |
| A state management library | ~~Sprint 2's cart is one reducer scoped to one screen.~~ **Reversed in Stage 3A.6.4:** Zustand was adopted ahead of the need, so the POS and Admin screens do not each invent a convention first. See [ADR 0006](adr/0006-zustand-for-renderer-shared-state.md). |
| A data-fetching library    | There is no server state. The only async source is a local IPC call.                                                                                                                                                                                             |
| File and crash logging     | Sprint 2. The `Logger` port exists; only the transport is missing, so no consumer will change.                                                                                                                                                                   |
| Continuous integration     | Not in the sprint brief. `pnpm verify` is the exact command a pipeline should run.                                                                                                                                                                               |
| Automated tests            | Not in the sprint brief. The architecture is built for them: services take injected dependencies, repositories are interfaces, and rules will be pure functions.                                                                                                 |
| Renderer chunk splitting   | The renderer is read from a local asar archive, not over HTTP. There is no cache to preserve, and electron-builder diffs updates at block level rather than per chunk.                                                                                           |
