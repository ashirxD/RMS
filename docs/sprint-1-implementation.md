# Sprint 1 — Implementation Reference

**Restaurant RMS · Offline-First Point of Sale**
Complete walkthrough of every file delivered in Sprint 1: what it contains, how
it works, and what it is intended to become.

---

## How to read this document

Sprint 1 delivers a **foundation**, not a feature. There is no order management,
no receipt printing, no SQLite query and no backend API — those are explicitly
out of scope. What exists instead is the skeleton those features will hang from,
plus one complete vertical slice (`system:get-app-info`) that proves every layer
of the skeleton is wired correctly.

The document is organised bottom-up, in dependency order: shared contracts
first, then the privileged main process, then the bridge, then the UI. Each file
gets:

- **What it is** — its one responsibility.
- **How it works** — the mechanics, with the non-obvious parts called out.
- **Why it is like that** — the constraint or trade-off behind the design.
- **What comes next** — how Sprints 2–4 extend it, where relevant.

Files reserved for later sprints contain only a README. Those READMEs are design
documents, not placeholders, and they are summarised here too.

### Conventions used throughout the codebase

| Convention             | Meaning                                                   |
| ---------------------- | --------------------------------------------------------- |
| `*.service.ts`         | Runs in the **main process**. Business logic. Privileged. |
| `*.client.ts`          | Runs in the **renderer**. Thin facade over IPC. No logic. |
| `PascalCase.tsx`       | A React component.                                        |
| `kebab-case.ts`        | Everything else.                                          |
| `<domain>:<verb-noun>` | An IPC channel name, e.g. `order:create`.                 |
| `T`-prefixed generics  | `TValue`, `TChannel` — descriptive, never bare `T`.       |

---

## 1. Executive overview

### 1.1 The constraint that shapes everything

> A restaurant must be able to take orders and print receipts with the internet
> down, the LAN down, and the backend permanently unreachable.

A till that stops working mid-service costs the customer real money and loses us
the account. Three consequences run through every file in this codebase:

1. **SQLite on the till is the source of truth.** The cloud is a replica that
   catches up later, never an authority consulted during service.
2. **Nothing on the order or print path awaits the network** — not for pricing,
   ticket numbering, kitchen publishing, or receipt generation.
3. **Identifiers are generated locally**, with no coordination, by many devices
   at once. Hence UUIDv7 (§3.2.3).

### 1.2 What was actually delivered

| Area         | Delivered                                                                                            |
| ------------ | ---------------------------------------------------------------------------------------------------- |
| Monorepo     | pnpm workspace, 5 packages, dependency catalog, hoisted linker for native modules                    |
| Desktop app  | Electron 38.8.6 + React 19 + TypeScript 5.9 + Vite 7, three build targets                            |
| Architecture | Clean Architecture split across the Electron process boundary, enforced three ways                   |
| IPC          | Typed contract, narrow preload bridge, validating router, `Result` envelope                          |
| Security     | contextIsolation, sandbox, no nodeIntegration, CSP, navigation guards, sender verification           |
| UI           | Bootstrap 5 shell, hash router, login + dashboard + 404 + error boundary                             |
| Tooling      | ESLint 9 flat config with type-aware rules and architectural import zones, Prettier, three tsconfigs |
| Packaging    | electron-builder NSIS configuration, verified producing a 1.26 MB `app.asar`                         |
| Docs         | This file, architecture guide, development guide, 5 ADRs, 15 folder-level READMEs                    |

**118 files.** 46 TypeScript, 14 TSX, 28 Markdown, 17 JSON, plus configuration.

### 1.3 The one vertical slice that exists

`system:get-app-info` is deliberately trivial as a feature and deliberately
complete as a proof. Requesting it exercises, in order:

```
DashboardPage (component)
  → useAppInfo (hook)
    → useServices → ServiceContext (renderer DI)
      → SystemClient.getAppInfo (renderer service)
        → getBridge() → window.rms.system.getAppInfo (preload bridge)
          → ipcRenderer.invoke ═══ PROCESS BOUNDARY ═══
            → IPC router: sender verification
            → IPC router: Zod schema validation
            → IPC router: correlation id + timing
              → SystemService.getAppInfo (main-process service)
                → Electron app API
            ← Result envelope
          ← structured clone across the boundary
        ← unwrapIpcResult (envelope → value or AppError)
      ← AsyncValue<AppInfo> discriminated union
    ← rendered table
```

Every one of those layers is real. Sprint 2 adds `order:create` by following the
identical path, with SQLite at the bottom instead of the Electron API.

### 1.4 Verification performed

Not asserted — executed:

| Check                                                      | Outcome                                                                                                   |
| ---------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `pnpm verify` (Prettier + ESLint + typecheck × 5 packages) | Clean                                                                                                     |
| `electron-vite build`                                      | main 20 kB CJS, preload 0.44 kB CJS, renderer 1.01 MB                                                     |
| Dev launch                                                 | Window renders, HMR live, dev-server origin trusted, `file:` trust disabled                               |
| Production launch (unpackaged)                             | IPC round-trip, 0 ms, no errors                                                                           |
| Packaged `.exe` launch                                     | `isPackaged: true`, preload + renderer loaded from inside `app.asar`, IPC round-trip, DevTools suppressed |
| Production CSP                                             | Verified present in built HTML — no `unsafe-eval`, no inline scripts                                      |
| Architectural lint zones                                   | Probe importing `electron` and a `*.service` produced 2 errors with actionable messages                   |
| `app.asar` size                                            | 1.26 MB                                                                                                   |

Four real defects were found and fixed during this verification; they are
documented in §12.

---

## 2. Repository root

### 2.1 `pnpm-workspace.yaml`

**What it is.** Declares which directories are workspace packages, and the
shared dependency catalog.

```yaml
packages:
  - 'apps/*'
  - 'packages/*'

catalog:
  typescript: ^5.9.2
  zod: ^4.1.5
  dayjs: ^1.11.13
  uuid: ^11.1.0
```

**How it works.** Any directory under `apps/` or `packages/` containing a
`package.json` becomes a workspace member. Members reference each other with
`"@rms/shared-types": "workspace:*"`, which pnpm resolves to a symlink rather
than a registry download.

The **catalog** is the important part. Packages write `"typescript": "catalog:"`
instead of a version range, and pnpm substitutes the value declared here. This
makes version skew structurally impossible: two packages cannot be type-checked
by different `tsc` versions, and two copies of Zod cannot end up in one bundle
producing `instanceof` failures that are nearly impossible to debug.

**Why.** Version drift across a monorepo is a slow, silent failure. Catalogs
turn "keep these in sync" from a discipline into a fact.

**Note.** `apps/kitchen-display`, `apps/waiter-app` and `apps/admin-panel` match
the `apps/*` glob but contain no `package.json`, so pnpm ignores them. They cost
nothing until work begins.

### 2.2 `package.json` (root)

**What it is.** The workspace orchestrator. Contains no runtime code.

Key fields:

```json
{
  "private": true,
  "type": "module",
  "packageManager": "pnpm@10.11.0",
  "engines": { "node": ">=20.19.0", "pnpm": ">=10.0.0" }
}
```

- **`private: true`** — prevents accidental `npm publish` of proprietary code.
- **`type: "module"`** — lets `eslint.config.js` use ESM `import` syntax and
  `import.meta.dirname`. Note this applies only to the root; the POS package
  deliberately omits it (§5.1).
- **`packageManager`** — Corepack pins the exact pnpm version, so every machine
  and the CI runner resolve the lockfile identically.
- **`engines`** — fails the install on an unsupported Node version rather than
  producing a confusing error later.

**Scripts.** Delegating wrappers so a developer never has to remember filter
syntax:

| Script                                   | Does                                                           |
| ---------------------------------------- | -------------------------------------------------------------- |
| `dev`, `build`, `preview`, `package:win` | Forward to `@rms/pos-desktop`                                  |
| `typecheck`                              | `pnpm -r --parallel typecheck` — every package concurrently    |
| `lint`, `lint:fix`                       | ESLint over the whole workspace                                |
| `format`, `format:check`                 | Prettier                                                       |
| **`verify`**                             | `format:check && lint && typecheck` — the pre-commit / CI gate |
| `clean`, `clean:deps`                    | Remove build output / node_modules                             |

**`pnpm.onlyBuiltDependencies`.** pnpm 10 blocks dependency lifecycle scripts by
default as a supply-chain defence. Electron's `postinstall` is what downloads
the ~200 MB platform binary, so without this allowlist `pnpm install` succeeds
but `electron` cannot run:

```json
"onlyBuiltDependencies": ["electron", "electron-winstaller", "esbuild"]
```

Three entries, each justified: Electron downloads its binary, esbuild downloads
its platform binary, electron-winstaller selects a 7-Zip architecture.

### 2.3 `.npmrc`

Four settings, each with a comment in the file explaining it:

| Setting                          | Reason                                                                                                                                                                                                                                                                                                                                                           |
| -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `node-linker=hoisted`            | Electron's native-module tooling (electron-builder, `@electron/rebuild`, node-gyp) resolves by walking a flat `node_modules` tree. pnpm's default isolated layout breaks that. Needed from Sprint 2 for `better-sqlite3`. **Cost:** forfeits pnpm's protection against phantom dependencies — partly offset by the ESLint import zones and per-target tsconfigs. |
| `shell-emulator=true`            | Runs `package.json` scripts through pnpm's POSIX shell emulator, so `rm -rf out` works identically on a Windows developer machine and a Linux CI runner. Avoids a `rimraf`/`cross-env` dependency.                                                                                                                                                               |
| `strict-peer-dependencies=false` | Peer ranges in the React/Electron ecosystem lag behind releases. Surfaced as warnings, not install failures.                                                                                                                                                                                                                                                     |
| `resolution-mode=highest`        | Deterministic resolution; the lockfile stays authoritative.                                                                                                                                                                                                                                                                                                      |

### 2.4 `tsconfig.base.json`

**What it is.** The compiler baseline every package extends. Declares no `lib`,
no `types` and no `include` — those are target-specific and set by the
consumers.

**Emit settings.** Every consumer of this code is a bundler (Vite, Rollup,
esbuild), so TypeScript never emits. It exists purely as a correctness gate:

```json
"target": "ES2023", "module": "ESNext", "moduleResolution": "bundler",
"isolatedModules": true, "verbatimModuleSyntax": true, "noEmit": true
```

`moduleResolution: "bundler"` is what allows `packages/*/package.json` to point
`exports` at raw `.ts` source. `verbatimModuleSyntax` forces `import type` to be
written explicitly, which guarantees type-only imports are erased — important
for the preload script, where an accidental value import would pull a module
into the sandboxed bundle.

**Strictness beyond `strict`.** `strict: true` alone leaves real gaps in a
system that handles money. The additional flags:

| Flag                                 | Catches                                                                                                       |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------- |
| `noUncheckedIndexedAccess`           | `array[i]` typed as `T`, when it is really `T \| undefined`. The classic off-by-one.                          |
| `exactOptionalPropertyTypes`         | `{ a?: string }` being assigned `undefined` explicitly — distinguishes "absent" from "present but undefined". |
| `noImplicitOverride`                 | A subclass method that no longer overrides anything after a rename.                                           |
| `noImplicitReturns`                  | A code path that silently returns `undefined`.                                                                |
| `noFallthroughCasesInSwitch`         | Missing `break`.                                                                                              |
| `noPropertyAccessFromIndexSignature` | Forces `process.env['FOO']`, so a typo is visible rather than silently `undefined`.                           |
| `useUnknownInCatchVariables`         | `catch (e)` is `unknown`, not `any` — forces narrowing before use.                                            |
| `allowUnreachableCode: false`        | Dead code after an early return.                                                                              |

### 2.5 `eslint.config.js`

The largest configuration file in the repository, and the one doing the most
architectural work. ESLint 9 flat config, ESM.

**Version note.** ESLint is pinned to v9 rather than v10 because
`eslint-plugin-react@7.37.5` declares peer support only up to `^9.7`. Running a
linting toolchain on an unsupported plugin combination is not worth being one
major ahead; the pin is revisited when the plugin ships v10 support.

**Layer 1 — baseline for all TypeScript.**

```js
extends: [
  js.configs.recommended,
  ...tseslint.configs.strictTypeChecked,
  ...tseslint.configs.stylisticTypeChecked,
]
languageOptions: { parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname } }
```

`strictTypeChecked`, not `recommended`. The rules requiring type information —
`no-floating-promises`, `no-misused-promises`, `no-unnecessary-condition` — are
exactly the ones that catch a dropped `await` in an order-saving path. A
syntax-only linter cannot see that class of bug. `projectService: true` lets
typescript-eslint locate the right tsconfig per file automatically across the
monorepo.

Notable explicit rules:

- **Six anti-`any` rules** (`no-explicit-any`, `no-unsafe-assignment`,
  `no-unsafe-call`, `no-unsafe-member-access`, `no-unsafe-return`,
  `no-unsafe-argument`). Banning the `any` keyword alone is insufficient —
  `any` leaks in from untyped libraries and `JSON.parse`. These close every
  route.
- **Async correctness as errors**, never warnings.
- **`no-console: error`** — the two legitimate console uses (the logger adapter,
  and the preload where no logger is reachable) carry targeted
  `eslint-disable` comments explaining themselves.
- **`no-restricted-syntax` banning `TSEnumDeclaration`** — enums emit runtime
  code, break under `isolatedModules`, and are nominally rather than
  structurally typed. `const` objects with `as const` are used instead.
- **`dot-notation` with `allowIndexSignaturePropertyAccess: true`** — required,
  because `noPropertyAccessFromIndexSignature` in the tsconfig _mandates_
  bracket access for index-signature keys. Without this option the two tools
  contradict each other.

**Layer 2 — React rules**, applied to renderer globs only.

**Layer 3 — the architectural boundary, renderer → privileged.** This is the
mechanism that makes "the UI never touches SQLite" a build failure:

```js
{
  files: RENDERER_GLOBS,          // apps/pos-desktop/src/**/*.{ts,tsx}
  ignores: PRIVILEGED_GLOBS,      // electron/**, ipc/main/**, *.service.ts, repositories/**, database/**
  rules: { 'no-restricted-imports': ['error', { paths: [...], patterns: [...] }] }
}
```

Blocked from the renderer: `electron`, `better-sqlite3`, `node:fs`, `node:path`,
`node:child_process`, and the patterns `**/electron/main/**`,
`**/electron/preload/**`, `**/ipc/main/**`, `**/repositories/**`,
`**/database/**`, `**/*.service`.

Every message names the correct alternative, e.g.:

> `'@/services/system/system.service'` import is restricted by a pattern. A
> `*.service.ts` runs in the main process. Use the matching `*.client.ts` facade
> instead.

**Layer 4 — the reverse boundary, privileged → renderer.** Equally important: a
service importing React acquires a rendering dependency and can no longer be
unit tested, reused by the backend, or reasoned about independently. Blocks
`react`, `react-dom`, `react-router`, `react-bootstrap`, and `**/components/**`,
`**/pages/**`, `**/hooks/**`, `**/store/**`, `**/routes/**`, `**/*.client`,
`**/ipc/renderer/**`. Also `no-restricted-globals` for `window`, `document` and
`localStorage`.

**Layer 5 — `prettierConfig` last**, disabling every stylistic rule that would
fight the formatter.

**Verified working.** A probe file placed in `src/pages/` importing both
`electron` and a `*.service` produced exactly the two expected errors.

### 2.6 Formatting and editor configuration

| File                      | Contents                                                                                                                                             |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `.prettierrc.json`        | 100-column width, single quotes, trailing commas, LF endings, 2-space indent                                                                         |
| `.prettierignore`         | `node_modules`, `out`, `dist`, `release`, `pnpm-lock.yaml`, minified assets                                                                          |
| `.editorconfig`           | UTF-8, LF, 2 spaces, trim trailing whitespace, final newline — enforced by the editor before Prettier ever runs                                      |
| `.vscode/extensions.json` | Recommends ESLint, Prettier, EditorConfig, spell-checker                                                                                             |
| `.vscode/settings.json`   | Format-on-save, ESLint auto-fix on save, workspace TypeScript SDK, `importModuleSpecifier: non-relative` so autocompleted imports use the `@/` alias |

### 2.7 `.gitignore` and `.gitattributes`

`.gitignore` covers dependencies, build output (`out/`, `dist/`, `release/`),
`.env` (with `!.env.example` re-included), logs, coverage, editor and OS files —
and critically **SQLite artefacts** (`*.sqlite`, `*.db`, `*.db-wal`, `*.db-shm`)
so real restaurant data can never be committed by accident.

`.gitattributes` normalises line endings to LF (`* text=auto eol=lf`) with CRLF
exceptions for Windows scripts, marks binaries, and flags `pnpm-lock.yaml` as
generated so it collapses in diffs.

---

## 3. `packages/shared-types`

The single source of truth for every type that crosses a process or application
boundary. **Contains no runtime dependencies** — the only values it exports are
frozen constant maps, so it is safe to import into the sandboxed preload script
as well as the main process, the renderer, and eventually the backend.

Consumed as TypeScript source via `"exports": { ".": "./src/index.ts" }`.

### 3.1 `src/common/result.ts`

Defines the explicit success/failure union used at every trust boundary.

```ts
export interface SerializedError {
  readonly code: AppErrorCode;
  readonly message: string;
  readonly details?: unknown;
}

export interface Success<TValue> {
  readonly ok: true;
  readonly value: TValue;
}
export interface Failure<TError> {
  readonly ok: false;
  readonly error: TError;
}

export type Result<TValue, TError = SerializedError> = Success<TValue> | Failure<TError>;
```

**How it works.** A discriminated union on the literal `ok` field. TypeScript
will not let a caller read `.value` until it has narrowed on `ok === true`, so
"forgot to handle the error case" becomes a compile error.

**Why `SerializedError` exists.** An `Error` thrown in the main process cannot
cross IPC intact — the structured clone algorithm discards the prototype, the
stack and any custom fields, leaving a mangled string. Every failure is
therefore flattened into this plain shape before it leaves the process that
produced it.

The `code` field is a closed union, not a string, which is what makes exhaustive
handling possible in the UI.

### 3.2 `src/errors/error-codes.ts`

```ts
export const APP_ERROR_CODES = {
  UNKNOWN: 'UNKNOWN',
  SYSTEM_CONFIGURATION_INVALID: 'SYSTEM_CONFIGURATION_INVALID',
  IPC_VALIDATION_FAILED: 'IPC_VALIDATION_FAILED',
  IPC_UNTRUSTED_SENDER: 'IPC_UNTRUSTED_SENDER',
  IPC_CHANNEL_NOT_REGISTERED: 'IPC_CHANNEL_NOT_REGISTERED',
  IPC_BRIDGE_UNAVAILABLE: 'IPC_BRIDGE_UNAVAILABLE',
  IPC_HANDLER_FAILED: 'IPC_HANDLER_FAILED',
} as const;

export type AppErrorCode = (typeof APP_ERROR_CODES)[keyof typeof APP_ERROR_CODES];
```

**The `as const` + indexed-access pattern** appears throughout the codebase and
is worth understanding once: `as const` makes every value a literal type, and
the indexed access derives a union of exactly those literals. The result behaves
like an enum but emits a plain object, tree-shakes, and is structurally typed.

**Grouping convention.** `SYSTEM_*` for infrastructure, `IPC_*` for the process
boundary. Sprints 2–4 add `ORDER_*`, `PRINTER_*`, `SYNC_*`, `DB_*`.

**Stability rule, stated in the file:** codes are logged, will be persisted in
the sync outbox, and will appear in support tooling. Never rename one — add a
new code and deprecate the old.

### 3.3 `src/system/app-info.ts`

```ts
export const RUNTIME_ENVIRONMENTS = {
  DEVELOPMENT: 'development',
  PRODUCTION: 'production',
} as const;

export interface AppInfo {
  readonly name: string;
  readonly version: string;
  readonly environment: RuntimeEnvironment;
  readonly isPackaged: boolean;
  readonly platform: string;
  readonly arch: string;
  readonly versions: RuntimeVersions; // electron, chrome, node
  readonly startedAt: string; // UTC ISO-8601
}
```

The payload of the one implemented channel. Every field is `readonly`.

**Design note.** `platform` is typed `string`, not `NodeJS.Platform`. This
package must remain free of `@types/node` so it can be imported into the
renderer and eventually a browser-based admin panel.

**Privacy note in the file:** this is surfaced in the UI and will be attached to
support bundles, so it deliberately carries no machine-identifying information
beyond platform and architecture.

### 3.4 `src/ipc/contract.ts` — the heart of the IPC design

```ts
export interface IpcContract {
  'system:get-app-info': {
    readonly request: undefined; // `undefined` denotes "no payload"
    readonly response: AppInfo;
  };
}

export type IpcChannel = keyof IpcContract;
export type IpcRequest<TChannel extends IpcChannel> = IpcContract[TChannel]['request'];
export type IpcResponse<TChannel extends IpcChannel> = IpcContract[TChannel]['response'];
```

**What it is.** One map from channel name to request/response types. Both sides
of the boundary derive their types from it.

**How it works.** `IpcRequest<'order:create'>` resolves to whatever that entry
declares. The main process types its handler with it, the preload types its
argument list with it, and the renderer types its return value with it — so a
mismatch is a compile error in three places simultaneously.

**Why `request: undefined` rather than `void`.** `void` as a property type is
semantically wrong (it means "ignore the return value") and typescript-eslint's
`no-invalid-void-type` correctly rejects it. `undefined` is accurate and pairs
with `z.undefined()` on the validation side.

### 3.5 `src/ipc/channels.ts`

```ts
export const IPC_CHANNELS = {
  SYSTEM_GET_APP_INFO: 'system:get-app-info',
} as const satisfies Readonly<Record<string, IpcChannel>>;

export const ALLOWED_IPC_CHANNELS: readonly IpcChannel[] = Object.freeze(
  Object.values(IPC_CHANNELS),
);
```

**The `satisfies` clause is the whole point.** It asserts that every value is a
valid `IpcChannel` _without_ widening the literal types. Rename or remove a key
in `contract.ts` and this file fails to compile — the constants cannot silently
drift from the contract.

Production code never types a channel literal; it references `IPC_CHANNELS.*`.

### 3.6 `src/ipc/envelope.ts`

```ts
export type IpcResult<TValue> = Result<TValue>;
```

A one-line alias that names the concept. Every IPC handler resolves with this
and **never rejects** — because `ipcRenderer.invoke` rejects with a
string-mangled `Error`, rejection is unusable as an error channel.

### 3.7 `src/ipc/bridge.ts`

```ts
export const BRIDGE_NAMESPACE = 'rms';

export interface SystemBridge {
  getAppInfo(): Promise<IpcResult<AppInfo>>;
}

export interface RmsBridge {
  readonly system: SystemBridge;
}
```

**What it is.** The exact surface exposed on `window`. The preload implements
it; `src/types/global.d.ts` declares `window.rms` as this type. One interface,
so the two cannot disagree.

**Why named methods and not a generic `invoke`.** A generic
`invoke(channel, payload)` would let _any_ script running in the renderer —
including one arriving through a compromised npm dependency — reach every
channel the main process registers. A channel allowlist does not help, because
it still grants access to everything on the list. Enumerating methods keeps the
reachable surface equal to exactly what the UI needs.

`BRIDGE_NAMESPACE` is exported so neither the preload nor the renderer
hard-codes the string `'rms'`.

### 3.8 `src/index.ts`

The public barrel. Every export is explicit and separated into `export` (values)
and `export type` (types), which keeps `verbatimModuleSyntax` happy and makes it
obvious at a glance that this package ships almost no runtime code.

### 3.9 `package.json` / `tsconfig.json`

```json
{ "type": "module", "exports": { ".": "./src/index.ts" }, "types": "./src/index.ts" }
```

The `exports` field pointing at `.ts` source is the "internal packages" pattern
(ADR 0004). No build step, no `dist/`, no stale output, and cross-package edits
hot-reload instantly. The tsconfig sets `lib: ["ES2023"]` with no DOM and no
`@types/node`, which mechanically guarantees the package stays environment-neutral.

---

## 4. `packages/shared-utils`

Pure, side-effect-free helpers with no I/O and no framework coupling. Depends on
`shared-types`, `dayjs` and `uuid`.

### 4.1 `src/result/result.ts`

Constructors and combinators for the `Result` union:

| Function                         | Purpose                                              |
| -------------------------------- | ---------------------------------------------------- |
| `ok(value)` / `err(error)`       | Constructors.                                        |
| `isOk(result)` / `isErr(result)` | Type guards that narrow the union.                   |
| `unwrapOr(result, fallback)`     | Extract or fall back.                                |
| `mapResult(result, fn)`          | Transform the success branch, pass failures through. |

**Design note.** There is deliberately **no throwing `unwrap()`**. At a UI
boundary a fallback is almost always the correct behaviour, and a total function
keeps the call site honest. The one place a throw is wanted — converting an IPC
envelope into an exception a React error boundary can catch — is explicit and
named `unwrapIpcResult` (§8.2).

### 4.2 `src/errors/app-error.ts`

```ts
export class AppError extends Error {
  public readonly code: AppErrorCode;
  public readonly details: unknown;
  public toSerialized(): SerializedError { ... }
}

export function isAppError(value: unknown): value is AppError;
export function toSerializedError(value: unknown, fallbackCode?: AppErrorCode): SerializedError;
```

**How it works.** `AppError` is the only error type application code throws. It
carries a closed-union `code`, so every layer above can react without
string-matching on messages — messages are for humans and change freely, codes
are contract.

**`toSerializedError` is a security boundary.** An `AppError` is serialised
faithfully. Anything else — a `TypeError`, a driver exception, a SQL error — is
reduced to a generic message:

> "An unexpected error occurred. Please retry, then contact support if it
> persists."

Raw exception text can leak absolute file paths, SQL fragments and connection
strings. None of that belongs in a renderer that ships to customer sites. The
full error, stack included, stays in the main-process log.

Note the constructor's careful handling of `cause`: it only passes the options
object when a cause was actually supplied, because `exactOptionalPropertyTypes`
distinguishes "absent" from "present but undefined".

### 4.3 `src/id/id.ts`

```ts
import { v7 as uuidV7, validate as isUuid } from 'uuid';

export function createId(): string {
  return uuidV7();
}
export function isValidId(value: string): boolean {
  return isUuid(value);
}
```

**Why v7 and not v4** — one of the most consequential decisions in the codebase
(ADR 0005):

1. Several tills generate primary keys concurrently, offline, with no
   coordination. An auto-increment sequence is impossible.
2. v7 embeds a 48-bit millisecond timestamp in its high bits, so keys sort
   chronologically. SQLite therefore appends to the right-hand edge of the
   B-tree instead of fragmenting it on random inserts — v4 would scatter writes
   across the index on the hot path.
3. Cloud sync gets a natural replay ordering for the outbox for free: no
   separate sequence column, no clock-skew tie-breaking during merge.
4. Still opaque enough to print on a receipt without leaking a record count, as
   an auto-increment integer would.

Wrapped in `createId()` so the choice sits behind one function if it ever needs
revisiting.

### 4.4 `src/time/clock.ts`

```ts
dayjs.extend(utc);

export function nowIso(): string; // UTC ISO-8601
export function toIso(value: Date | string | number): string;
export function formatLocal(value, format = 'DD MMM YYYY, HH:mm'): string;

export interface Clock {
  nowIso(): string;
}
export const systemClock: Clock = Object.freeze({ nowIso });
```

**The rule this file encodes:** every stored or synchronised instant is UTC
ISO-8601; local time is a _presentation_ concern applied only at render. Tills
run across time zones and through daylight-saving transitions, and storing local
time makes ordering ambiguous exactly when reconciliation matters most.

**The `Clock` interface exists for testability.** Services take it as an
injected dependency rather than calling `nowIso()` directly, which keeps
time-dependent business rules — shift boundaries, receipt timestamps, sync
windows — deterministic under test. Those are business rules, and a business
rule that reaches for the wall clock cannot be tested.

Note the import is `dayjs/plugin/utc.js` with the extension, required under
`moduleResolution: "bundler"` with dayjs's export map.

### 4.5 `src/index.ts`, `package.json`, `tsconfig.json`

Barrel export; same source-only packaging as `shared-types`. The tsconfig sets
`types: []` explicitly, which prevents ambient `@types/*` packages from leaking
in through the hoisted `node_modules` layout and keeps the package genuinely
environment-neutral.

---

## 5. `packages/receipt-templates`

**Scaffolded, not implemented (Sprint 3).** `src/index.ts` exports a single
version constant and a long comment explaining the intended design; the README
is the real content.

**Why it is a separate package rather than POS-internal code.** A receipt must
be produced in three places over the product's life:

| Consumer           | Output                                    |
| ------------------ | ----------------------------------------- |
| `apps/pos-desktop` | ESC/POS bytes to a thermal printer        |
| `apps/backend`     | PDF, for emailed and archived copies      |
| `apps/admin-panel` | HTML preview when an owner edits branding |

If the layout lived inside the POS printer service, the other two would
reimplement it and drift — and a customer would receive an emailed receipt that
does not match the one printed at the counter.

**Design constraints recorded for Sprint 3:**

- A template is **data**, not code: an ordered list of blocks (`text`,
  `key-value`, `divider`, `barcode`, `cut`) with alignment and emphasis flags.
- **No ESC/POS in this package** — byte encoding is transport, and lives in the
  POS printer adapter.
- **No build-time locale assumptions** — currency and date formatting are passed
  in, so one template serves every tenant.
- **Templates are versioned**, and the version is persisted with the order, so a
  receipt reprinted six months later renders exactly as it did originally. That
  is a legal requirement in most jurisdictions.

---

## 6. `apps/backend` and the reserved applications

### 6.1 `apps/backend`

A real workspace package with `package.json`, `tsconfig.json` and a placeholder
`src/index.ts` exporting `BACKEND_IMPLEMENTATION_STATUS = 'not-implemented'`. No
server framework is installed — Sprint 1 explicitly excludes backend APIs.

It exists now so the workspace graph, the shared type contract and the tooling
pipeline are proven end-to-end before any API surface is designed.

**The non-negotiable constraint recorded in its README:** the POS never calls
this service on the order-taking or receipt-printing path. Losing it for a week
loses no data — it only delays replication.

Planned responsibilities: idempotent sync ingest keyed by mutation id;
last-writer-wins conflict resolution with an append-only audit trail;
`tenantId` scoping enforced at the query layer; event fan-out to the KDS and
waiter apps; and reporting aggregations the tills should not compute.

**Why it is empty today:** designing a sync API before the local schema exists
produces a protocol shaped around guesses. Sprint 2 defines the SQLite schema
and repository ports; this service is designed against those, not ahead of them.

### 6.2 `apps/kitchen-display`, `apps/waiter-app`, `apps/admin-panel`

README only — deliberately not workspace packages, because an empty
`package.json` slows every `pnpm install` for no benefit. Each README records
the design constraints the app must inherit when work begins:

- **Kitchen Display.** Runs on a different machine, so it cannot read the till's
  SQLite file — and does not need to. It consumes `@rms/shared-types`, and the
  POS gains an `OrderEventPublisher` port injected at the composition root.
  `OrderService` itself does not change. LAN-first transport with cloud
  fallback, so the kitchen keeps receiving tickets when the internet is down. If
  the KDS is unreachable, order taking must continue unaffected — publishing is
  an outbox append, never on the critical path of `createOrder`.
- **Waiter tablet.** Shares the types and utils packages, so an order created on
  a tablet is byte-compatible with one created on the till. Generates UUIDv7 ids
  locally so a waiter can keep working in a WiFi dead spot.
- **Admin panel.** The one application that is **online-only by design** — it is
  administrative, not operational, so a network dependency is acceptable there
  and nowhere else. Renders receipt previews from `@rms/receipt-templates`,
  which is precisely why that package exists. Configuration changes reach a till
  asynchronously; the POS never blocks on fresh configuration.

---

## 7. `apps/pos-desktop` — configuration and build

### 7.1 `package.json`

**No `"type": "module"`, deliberately.** This is a load-bearing omission. With
`sandbox: true`, Electron cannot load an ESM preload script, so the main and
preload bundles must be CommonJS. Declaring the package as ESM would make
electron-vite emit `.mjs` and the preload would fail to load, producing a window
with `window.rms === undefined`. Keeping the package CommonJS also gives the
main bundle a working `__dirname`, which `paths.ts` relies on.

**`"main": "./out/main/index.js"`** — the compiled entry Electron executes.

**`dependencies` is empty. This is correct, and it looks wrong.**

electron-builder copies everything in `dependencies` into the shipped
`app.asar`; `devDependencies` are excluded. Vite bundles both the renderer _and_
the main process, so React, Bootstrap, react-icons, react-router and Zod are all
**build-time** dependencies — their code is already inside `out/`. Listing them
under `dependencies` shipped a second, never-loaded copy and inflated
`app.asar` from 1.3 MB to **116.6 MB**, almost all of it `react-icons`.

The rule, recorded in a `//dependencies` comment key in the file itself:

| Belongs in…       | When                                                                                     |
| ----------------- | ---------------------------------------------------------------------------------------- |
| `devDependencies` | It gets bundled. Nearly everything.                                                      |
| `dependencies`    | It must be `require`d from disk at runtime and cannot be bundled — i.e. a native module. |

Sprint 2 adds `better-sqlite3` to `dependencies`, and `externalizeDepsPlugin`
externalises it automatically.

**`"electron": "38.8.6"` — pinned exactly, not ranged.** The Electron version
fixes the Chromium and Node ABI that `better-sqlite3` will be rebuilt against,
so it must be identical on every developer machine and in the release pipeline.
electron-builder also rejects a range outright, because it downloads platform
binaries for one specific release.

**Scripts:**

| Script           | Purpose                                                                                         |
| ---------------- | ----------------------------------------------------------------------------------------------- |
| `dev`            | `electron-vite dev` — dev server + watch builds + Electron, hot reload on all three             |
| `dev:inspect`    | Adds `--inspect=5858` for attaching a main-process debugger                                     |
| `build`          | `typecheck && electron-vite build` — type errors fail the build before bundling                 |
| `preview`        | Runs the production build unpackaged                                                            |
| `typecheck`      | Both tsconfigs in sequence                                                                      |
| `rebuild:native` | `electron-builder install-app-deps` — rebuilds native modules against Electron's ABI (Sprint 2) |
| `package:dir`    | Unpacked build; fast validation of packaging configuration                                      |
| `package:win`    | NSIS installer into `release/<version>/`                                                        |
| `clean`          | `rm -rf out release node_modules/.tmp` — works on Windows via the pnpm shell emulator           |

### 7.2 The three tsconfigs

A deliberate three-file arrangement solving two conflicting needs: the editor
wants one project spanning everything, while correctness demands the two
processes see different global environments.

**`tsconfig.json` — editor-facing.** Spans both processes so IDE navigation and
autocomplete work across the whole app with a single project. Declares the path
alias **once**:

```json
"baseUrl": ".", "paths": { "@/*": ["./src/*"] }
```

A single alias, deliberately. Fifteen aliases (`@components/*`, `@hooks/*`, …)
would be fifteen things to keep synchronised, and `@types/*` in particular would
shadow the DefinitelyTyped scope. `@/` plus workspace package names is
unambiguous and lets the editor do the rest. `vite-tsconfig-paths` reads this
file, so all three build targets honour the alias with no second alias map.

**`tsconfig.node.json` — privileged side.** Extends the above and overrides:

```json
"lib": ["ES2023"],                          // no DOM
"types": ["node", "electron-vite/node"]
```

Excluding DOM is the mechanical half of "business logic never lives in the UI":
referencing `window`, `document` or `localStorage` from a service, repository or
IPC handler is a compile error. Its `include` list is the authoritative
inventory of files that run with Node privileges, so privilege creep is visible
in review.

**`tsconfig.web.json` — renderer.** Overrides:

```json
"lib": ["ES2023", "DOM", "DOM.Iterable"],
"types": ["vite/client"],                   // no @types/node
"jsx": "react-jsx"
```

Omitting `node` types means `import fs from 'node:fs'` or `process.env` in a
React component is a compile error. The renderer is a sandboxed browser context
and the type system models it as one. `exclude` keeps privileged code out of the
program.

`pnpm typecheck` runs both target configs. Project references and `composite`
were considered and rejected — they conflict with source-consumed workspace
packages, because `rootDir` cannot span the workspace, and would reintroduce the
build-ordering problem ADR 0004 avoids.

### 7.3 `electron.vite.config.ts`

Three separate builds from one config, because Electron is three separate
runtime environments.

**Shared plugins.** `externalizeDepsPlugin({ exclude: WORKSPACE_PACKAGES })` and
`tsconfigPaths()`.

The `exclude` list is a **permanent guard**, not a current necessity. Workspace
packages ship TypeScript source; externalising one would emit
`require('@rms/shared-utils')` into the bundle and fail at runtime with a syntax
error. Moving them into `dependencies` is a natural instinct — this exclusion
makes it harmless.

**`main`** — output `out/main`, entry `src/electron/main/index.ts`, env prefix
`MAIN_VITE_`, inline sourcemaps in development, minified in production.

**`preload`** — output `out/preload`, entry `src/electron/preload/index.ts`.
Built to CommonJS (inherited from the package type), which is what makes
`sandbox: true` possible.

**`renderer`** — `root: __dirname` so `index.html` sits at the app root in
normal Vite fashion. Plugins: React, tsconfig paths, and the CSP injector.
`target: 'chrome128'` because Electron fixes the Chromium version, so
down-levelling further is wasted work.

Two documented decisions in this block:

- **`chunkSizeWarningLimit: 1500`.** Vite's 500 kB warning is a heuristic about
  _network transfer_. The renderer is read from a local asar archive over
  `file://`, so size costs disk, not latency. Raised rather than silenced, so a
  genuinely pathological regression still surfaces.
- **No `manualChunks`.** Vendor splitting exists to preserve HTTP cache entries
  across deploys, and there is no HTTP cache here — the renderer ships inside
  the installer, and electron-builder diffs updates at block level rather than
  per JavaScript chunk. An earlier attempt also demonstrated the trap: the
  object form of `manualChunks` matches package _entry points_, so React's
  internal CommonJS implementation modules escaped the group and landed back in
  the application chunk anyway.

### 7.4 `build-plugins/content-security-policy.ts`

A small Vite plugin that injects an environment-appropriate CSP into the
renderer HTML at build time, replacing the `<!--content-security-policy-->`
placeholder in `index.html`.

**Production policy** — no remote anything, no inline scripts, no `eval`:

```
default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline';
img-src 'self' data:; font-src 'self' data:; connect-src 'self';
media-src 'none'; object-src 'none'; frame-src 'none'; worker-src 'self';
base-uri 'none'; form-action 'none'; frame-ancestors 'none'
```

`connect-src 'self'` means a compromised dependency has nowhere to exfiltrate
order or payment data to. `'unsafe-inline'` appears for `style-src` only,
because React writes `style` attributes for layout — it is **not** present for
`script-src`.

**Development policy** adds `'unsafe-inline'` and `'unsafe-eval'` to
`script-src` and `ws://localhost:*` to `connect-src`, because Vite's HMR client
needs an inline module preamble, the React Refresh transform needs `eval`, and
HMR needs a WebSocket. These relaxations exist only while the dev server runs
and never reach a packaged artefact.

**The plugin throws if the placeholder is missing**, rather than silently
producing an unprotected page. A missing CSP should fail the build, not ship.

**Why a `<meta>` tag rather than an HTTP header.** A packaged Electron renderer
is served over `file://`, where there are no response headers to attach a policy
to.

### 7.5 `index.html`

Ten lines. The CSP placeholder, viewport, title, `<div id="root">`, and a module
script pointing at `/src/renderer.tsx`.

### 7.6 `electron-builder.yml`

```yaml
appId: com.restaurantrms.pos
productName: Restaurant RMS POS
directories: { buildResources: build, output: release/${version} }
files: [ out/**/*, package.json, '!**/*.map' ]
asar: true
asarUnpack: [ '**/*.node' ]
npmRebuild: true
win: { target: [ { target: nsis, arch: [x64] } ] }
```

- **Only the build output ships.** `files` is limited to `out/` and
  `package.json`; source, configuration and tests never reach a customer
  machine.
- **`asar: true`** — a single archive means faster cold start and no loose
  source on disk.
- **Native binaries stay unpacked.** `asarUnpack` excludes `.node` files from
  the archive, because the dynamic linker cannot load them from inside one.
  Configured now so Sprint 2's `better-sqlite3` works without a packaging
  change.
- **`npmRebuild: true`** — rebuilds native dependencies against Electron's ABI
  rather than Node's.
- **`output: release/${version}`** — versioned, so successive release candidates
  sit side by side.

**NSIS settings:** `oneClick: false`, `perMachine: false`,
`allowToChangeInstallationDirectory: true`, `deleteAppDataOnUninstall: false`.
Per-user install by default because restaurant staff accounts rarely have local
administrator rights, and requiring elevation blocks unattended updates.

`build/README.md` documents the missing `icon.ico`, the optional NSIS sidebar,
and the `CSC_LINK` / `CSC_KEY_PASSWORD` code-signing variables that must live in
a pipeline secret store rather than in `.env`.

### 7.7 `.env.example`

Documents three variables and, more importantly, the **two kinds** of
configuration:

| Prefix        | Read at                 | Visible to                | Use for                     |
| ------------- | ----------------------- | ------------------------- | --------------------------- |
| `VITE_*`      | Build time, renderer    | Anyone with the installer | Product name, feature flags |
| `MAIN_VITE_*` | Build time, main        | Anyone with the installer | Default log level           |
| `RMS_*`       | **Run time**, main only | The machine's environment | On-site overrides           |

Build-time values are inlined into the bundle as string literals, so **they must
never hold a secret**. Run-time `RMS_*` values let a support engineer raise log
verbosity on a customer machine without shipping a new build — genuinely
valuable for a product deployed to restaurants with no remote access.

Variables defined: `VITE_APP_NAME`, `MAIN_VITE_LOG_LEVEL`,
`MAIN_VITE_OPEN_DEVTOOLS`, and the optional `RMS_LOG_LEVEL` override.

---

## 8. The Electron main process

### 8.1 `src/electron/main/index.ts` — entry point

Reads as a sequence of intentions; every step delegates to a focused module.
Nothing here knows what an order or a receipt is.

```ts
if (app.requestSingleInstanceLock()) {
  void bootstrap();
} else {
  app.quit();
}
```

**The single-instance lock is claimed first**, before the container is built, so
a double launch never gets as far as opening the database. Two processes writing
the same SQLite file would produce split ticket numbering and duplicate
receipts.

`bootstrap()` then: creates the container, sets the Windows Application User
Model ID, installs the security policy, registers lifecycle handlers, awaits
`app.whenReady()`, opens the window, and logs readiness.

**`reportFatalStartupError`** handles a failure before the window exists. There
is no UI to report it in, and a silent exit is indistinguishable from "the
shortcut is broken" to restaurant staff — so it shows a native
`dialog.showErrorBox` with the error code and message, and exits with code 1.
The machine can then be diagnosed on site. It logs via `console.error` with a
targeted lint exemption, because the logger itself may be what failed.

### 8.2 `src/electron/main/composition-root.ts`

The single place where concrete implementations are chosen and wired.

```ts
export function createAppContainer(): AppContainer {
  const config = createAppConfig();
  const logger = createConsoleLogger({ minimumLevel: config.logLevel });
  const system = createSystemService({ config });
  const ipcRouter = createIpcRouter({ config, logger });
  registerIpcHandlers(ipcRouter, { systemService: system });
  const mainWindow = new MainWindowController({ config, logger });
  return { config, logger, ipcRouter, mainWindow, services: { system }, dispose };
}
```

**Construction order is dependency order:** configuration, then logging, then
services, then the transport that exposes them, then presentation.

**No DI container library, deliberately.** Explicit constructor injection is
fully type-checked, needs no decorators or `reflect-metadata`, survives bundling
and tree-shaking intact, and produces stack traces that point at real code. A
container's one advantage — automatic resolution — only pays for itself at a
dependency count this application will not reach for a long time, and it can be
introduced behind this same function if it ever does.

`AppContainer` is an interface, so a test can build one from fakes and exercise
the whole main process without Electron.

`dispose()` tears down IPC handlers and is where Sprint 2 closes the SQLite
connection so WAL checkpoints flush before exit.

### 8.3 `src/electron/main/config/env.ts`

Zod-validated build-time and run-time environment for the main process.

```ts
const booleanFromEnv = z
  .enum(['true', 'false', '1', '0'])
  .transform((v) => v === 'true' || v === '1');

const mainEnvSchema = z.object({
  logLevel: z.enum(LOG_LEVELS).default('info'),
  openDevTools: booleanFromEnv.default(false),
});
```

**Two subtleties worth understanding.**

_Explicit member access is mandatory._ Vite performs a **textual substitution**
of `import.meta.env.MAIN_VITE_X`, so the env object does not exist at runtime
and cannot be spread or iterated. `readRawEnv()` therefore lists each key by
hand — which doubles as the documented inventory of build-time configuration.

_Empty strings are filtered before parsing._ An unset `.env` entry yields `''`,
which is a _provided_ value as far as Zod is concerned and would defeat
`.default()`. The filter removes both `undefined` and `''` so defaults apply
correctly.

_Booleans are strict._ Only `true`, `false`, `1`, `0` are accepted. A typo is a
configuration error, not a falsy value — silently treating `MAIN_VITE_OPEN_DEVTOOLS=treu`
as `false` is how a till ends up in an unexpected mode.

Run-time `RMS_*` values take precedence over build-time ones. Failure throws an
`AppError` with `SYSTEM_CONFIGURATION_INVALID` and a `z.treeifyError` payload,
which surfaces in the startup dialog.

### 8.4 `src/electron/main/config/app-config.ts`

Resolves the frozen, immutable `AppConfig` for one run: app user model ID,
environment, `isPackaged`, log level, DevTools flag, `startedAt`, the renderer
trust policy, and the dev-server URL.

Two decisions embedded here:

**`openDevTools: env.openDevTools && isDevelopment`** — DevTools never open in a
packaged build, whatever the environment says.

**`resolveRendererTrust(devServerUrl)`** — exactly one renderer source is
trusted per run:

```ts
devServerUrl === undefined
  ? { origins: [], fileUrl: pathToFileURL(resolveRendererIndexPath()).href }
  : { origins: [new URL(devServerUrl).origin], fileUrl: undefined };
```

With a dev server running, its HTTP origin is trusted and `file:` URLs are
rejected outright. Serving from disk, the single `index.html` that `loadFile`
receives is trusted — **not** the `file:` scheme in general, which would extend
trust to every document on the machine.

`ELECTRON_RENDERER_URL` is read with dot notation because `electron-vite/node`
declares it explicitly on `ProcessEnv`; it is not an index-signature key.

No other module reads `process.env` or `import.meta.env`. Configuration is
resolved once, frozen, and injected.

### 8.5 `src/electron/main/logging/logger.ts` and `console-logger.ts`

**`logger.ts`** defines the port: `LOG_LEVELS`, `LogLevel`, `LogContext`, the
`Logger` interface with `debug/info/warn/error` plus `child(scope)`, and a
severity map for threshold comparison.

Application services depend on this interface, never on `console` or a concrete
logging library. Sprint 1 ships a console adapter; adding a rotating file
transport and a crash-report uploader later is a composition-root change with no
edits to any service.

**`console-logger.ts`** implements it: timestamped single-line entries
(`2026-08-02T09:54:03.313Z INFO  [ipc:system:get-app-info] Handled { … }`),
level filtering against the configured threshold, and `child(scope)` returning a
new logger with an accumulated scope prefix. That is what produces
`[ipc]` → `[ipc:system:get-app-info]` nesting in the logs.

This is the one module with a file-level `no-console` exemption, labelled as the
single sanctioned console boundary.

`LogContext` is documented as never carrying PII or card data.

### 8.6 `src/electron/main/paths.ts`

```ts
export function resolvePreloadPath(): string {
  return join(__dirname, '../preload/index.js');
}
export function resolveRendererIndexPath(): string {
  return join(__dirname, '../renderer/index.html');
}
```

Trivial, and centralised for a specific reason: **three modules need the
renderer entry path** — the window that loads it, and the security policy and
IPC router that must recognise it as trusted. Three independent `join()` calls
would be three chances for the security check to drift away from what is
actually loaded.

Because electron-vite emits `out/main`, `out/preload` and `out/renderer` side by
side and electron-builder preserves that layout inside `app.asar`, these resolve
correctly in development and in a packaged build with no branch. Verified: in
the packaged run they resolved to
`…/resources/app.asar/out/renderer/index.html`.

### 8.7 `src/electron/main/security/renderer-trust.ts`

The single authority on what counts as "our own renderer", used by both the
navigation guard and the IPC sender check.

```ts
export interface RendererTrustPolicy {
  readonly origins: readonly string[]; // dev-server origins
  readonly fileUrl: string | undefined; // exact file: URL of the renderer document
}

export function isTrustedRendererUrl(url: string | undefined, policy: RendererTrustPolicy): boolean;
```

**Why one function for two callers.** They must agree exactly. A URL the
navigation guard permits but the IPC router rejects produces a window that
renders and then silently fails every call; the reverse is a privilege hole.

**The `file:` problem this file solves.** `new URL('file:///C:/x').origin` is the
**string `"null"`**, and `.protocol` is `"file:"` — never `"file://"`. File URLs
therefore cannot be compared the way HTTP origins can. An earlier implementation
compared `parsed.protocol === 'file://'`, which is never true, and consequently
rejected the application's own renderer in every packaged build.

The fix compares the **decoded pathname** against the one document actually
loaded, which is also tighter than trusting the `file:` scheme wholesale.
`isSameFileDocument` lower-cases the path on Windows and macOS, whose
filesystems are case-insensitive, and compares exactly on Linux.

### 8.8 `src/electron/main/security/security-policy.ts`

Defence in depth, registered against `app.on('web-contents-created')` rather
than a single window — so any future window (a customer-facing display, a print
preview) inherits the same rules automatically instead of relying on the author
to remember.

`contextIsolation` and `sandbox` already block the direct routes into Node.
These handlers close the indirect ones:

1. **`will-navigate`** — blocked unless `isTrustedRendererUrl` approves. Stops a
   compromised page navigating the privileged window somewhere it controls.
2. **`setWindowOpenHandler`** — always returns `deny`. `https:` and `mailto:`
   URLs are handed to the OS browser via `shell.openExternal`, where they are
   outside the app's privilege boundary; everything else is logged and dropped.
   A native popup would otherwise inherit privileges.
3. **`will-attach-webview`** — prevented. An easy privilege-escalation vector if
   a tag is ever injected into the DOM.
4. **`setPermissionRequestHandler` / `setPermissionCheckHandler`** — deny
   everything. `GRANTED_PERMISSIONS` is an empty frozen array: a POS needs no
   camera, microphone, geolocation, notifications or clipboard-read. Anything a
   future feature genuinely requires is added deliberately and reviewed.

Every denial is logged with the offending URL or permission.

### 8.9 `src/electron/main/window/window-defaults.ts`

Window sizing constants and, more importantly, the security-critical
`webPreferences` isolated into their own frozen object — so the settings that
make the renderer safe are reviewed as a unit and cannot be diluted by an
unrelated change to window sizing.

```ts
export const SECURE_WEB_PREFERENCES = Object.freeze({
  contextIsolation: true,
  nodeIntegration: false,
  nodeIntegrationInWorker: false,
  nodeIntegrationInSubFrames: false,
  sandbox: true,
  webSecurity: true,
  allowRunningInsecureContent: false,
  experimentalFeatures: false,
  spellcheck: false,
  webviewTag: false,
});
```

Each is annotated in the file. `sandbox: true` is the one that turns "the UI
must not touch SQLite" from a review rule into a kernel-enforced guarantee — and
it is also why the preload is kept minimal, since sandboxing constrains the
preload to Electron's renderer API only.

`MIN_WINDOW_WIDTH = 1024` / `MIN_WINDOW_HEIGHT = 700` is the smallest viable POS
layout — an order grid beside a running ticket. Below that the cashier starts
scrolling, which costs seconds per order. `WINDOW_BACKGROUND_COLOR` matches the
renderer's page background so there is no white flash on cold start.

### 8.10 `src/electron/main/window/main-window.ts`

`MainWindowController` owns the single operator-facing window. A class rather
than free functions because window state is genuinely stateful and long-lived,
and because a second window type (customer display, print preview) will want the
same lifecycle handling.

- **`open()`** — reuses and focuses an existing window if present; otherwise
  constructs one with `createWindowOptions()` and loads the renderer.
- **Paint-then-show** — `show: false` at construction, then `show()` on
  `ready-to-show`. The window is only mapped once the renderer has produced its
  first frame, removing the white flash on cold start. DevTools open here if
  configured.
- **`render-process-gone`** and **`did-fail-load`** are logged at error level. A
  crashed renderer must never take the till down silently mid-service.
- **`focus()`** — restores and focuses, used when a second instance is launched.
- **`loadRenderer()`** — the only place in the codebase that needs to know the
  difference between dev server and packaged bundle.

### 8.11 `src/electron/main/lifecycle/app-lifecycle.ts`

Wires Electron's lifecycle to the container, kept separate so the entry point
stays a readable sequence of intentions.

| Event                                      | Behaviour                                                                                                                                                                                            |
| ------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `second-instance`                          | Focus the existing window. A till must never run two instances — two processes on one SQLite file means split ticket numbering and duplicate receipts.                                               |
| `activate`                                 | macOS dock behaviour; harmless on Windows and keeps the app portable.                                                                                                                                |
| `window-all-closed`                        | Quit, except on macOS.                                                                                                                                                                               |
| `before-quit`                              | `container.dispose()`.                                                                                                                                                                               |
| `uncaughtException` / `unhandledRejection` | Logged. An unhandled rejection that silently kills a promise chain mid-order is far worse than a logged, visible failure. From Sprint 2 these also flush the write-ahead log before any forced exit. |

---

## 9. The preload bridge

### 9.1 `src/electron/preload/bridge.ts`

```ts
type InvokeArgs<TChannel extends IpcChannel> =
  IpcRequest<TChannel> extends undefined ? [] : [payload: IpcRequest<TChannel>];

async function invoke<TChannel extends IpcChannel>(
  channel: TChannel,
  ...args: InvokeArgs<TChannel>
): Promise<IpcResult<IpcResponse<TChannel>>>;
```

**`InvokeArgs` is a small piece of type engineering that pays off per channel.**
Channels declaring `request: undefined` take no argument at all; every other
channel requires exactly one. Modelling it as a tuple rather than an optional
parameter makes "forgot to pass the payload" a compile error instead of a
validation failure discovered at run time.

**`invoke` is private to this module.** The renderer never receives it — see
§3.7 for why a generic pipe is a security regression.

**`createBridge()`** returns the object published to the renderer, frozen at
every level. `contextBridge` already copies values across the isolation
boundary, so mutation could not leak back into the preload realm; freezing is
defence in depth against renderer code monkey-patching the API other renderer
code relies on.

### 9.2 `src/electron/preload/index.ts`

Fourteen lines of executable code, and the entire door between the sandboxed
renderer and the privileged main process. Three rules govern it, stated in the
file:

1. **No business logic.** It is a transport shim.
2. **No Node APIs.** The window runs with `sandbox: true`, so only Electron's
   renderer-side modules are available — and relying on nothing else is what
   keeps that setting possible.
3. **Nothing is exposed that the UI does not demonstrably need.** Every method
   added permanently widens the attack surface.

The `contextBridge.exposeInMainWorld` call is wrapped in `try/catch`: if it
throws, `contextIsolation` has been disabled, which is a security regression
that must not ship silently.

**Compiled output is 0.44 kB of CommonJS**, verified:

```js
"use strict";const t=require("electron"),r={SYSTEM_GET_APP_INFO:"system:get-app-info"};…
```

CommonJS is required — `sandbox: true` cannot load an ESM preload.

---

## 10. The IPC layer

### 10.1 `src/ipc/main/ipc-router.ts`

The most consequential file in the transport layer. Wraps `ipcMain.handle` with
every cross-cutting concern, so handlers contain nothing but their use case — no
try/catch, no validation boilerplate, no logging ceremony.

**Registration is type-safe and schema-mandatory:**

```ts
register<TChannel extends IpcChannel>(
  channel: TChannel,
  schema: ZodType<IpcRequest<TChannel>>,
  handler: IpcHandler<TChannel>,
): void
```

The schema is not optional. TypeScript guarantees a payload's shape only at
compile time; the value arriving over IPC is attacker-controllable in principle,
so it is validated at run time before any handler sees it.

Duplicate registration throws immediately at startup rather than silently
replacing a handler.

**What every call passes through, in order:**

1. **Correlation id** — a UUIDv7 from `createId()`, plus a `performance.now()`
   start mark.
2. **Scoped logger** — `routerLogger.child(channel)`, producing
   `[ipc:system:get-app-info]`.
3. **Sender verification** — `isTrustedRendererUrl(event.senderFrame?.url, …)`.
   Without this, any frame the renderer is tricked into loading could invoke
   privileged channels. The navigation guards should already prevent that; this
   is the second line of defence at the point of privilege. Failure returns
   `IPC_UNTRUSTED_SENDER`.
4. **Schema validation** — `schema.safeParse(rawPayload)`. Failure returns
   `IPC_VALIDATION_FAILED` with the Zod issues attached.
5. **Handler execution** inside `try/catch`.
6. **Success** → `ok(value)`, with a debug log carrying the correlation id and
   rounded duration.
7. **Failure** → the full error including stack is logged in the main process;
   only a sanitised `toSerializedError(caught, IPC_HANDLER_FAILED)` envelope
   crosses to the renderer.

**The handler never rejects.** Every path resolves with an `IpcResult`.

`IpcHandlerContext` gives handlers the scoped logger, the correlation id and the
raw event, rather than having them reach for globals — which keeps them pure
enough to unit test and makes a single user action traceable end to end.

`dispose()` removes every registered handler at shutdown.

**Why this is worth the abstraction:** adding rate limiting, an audit trail or a
permission check later is a change to this one file rather than to every
handler.

### 10.2 `src/ipc/main/handlers/system.handlers.ts`

```ts
router.register(IPC_CHANNELS.SYSTEM_GET_APP_INFO, z.undefined(), () =>
  dependencies.systemService.getAppInfo(),
);
```

The complete file, minus documentation. Handlers are **controllers** in the
Clean Architecture sense: they translate a transport message into a service call
and nothing more. There is no branching and no business rule here — if one
appears, it belongs in the service.

### 10.3 `src/ipc/main/register-handlers.ts`

The complete inventory of IPC surface the main process exposes — one call per
domain, with commented placeholders for Sprints 2–4.

Reviewing this one file answers "what can the UI ask the privileged process to
do?" without reading the rest of the codebase, which is exactly the question a
security review needs answered.

### 10.4 `src/ipc/renderer/ipc-client.ts`

The renderer half. Two functions.

**`getBridge()`** returns `window.rms`, or throws an `AppError` with
`IPC_BRIDGE_UNAVAILABLE`. The bridge is absent only when something is
structurally wrong — preload failed to load, or the window was created without
it. Surfacing that as a recognisable error rather than a `TypeError` on
`undefined` means the UI can show "the application is not installed correctly"
instead of a blank screen.

**`unwrapIpcResult(result)`** collapses an envelope into its value, throwing an
`AppError` on failure while **preserving the error code**, so callers that need
to branch on a specific failure still can.

**Why convert back to exceptions.** The `Result` envelope exists so failures
survive the process boundary intact. Once safely inside the renderer, exceptions
are the more ergonomic shape: a React error boundary or a single `try/catch` in
a hook handles them in one place instead of every call site re-checking `ok`.
The conversion point is explicit and named, so the two idioms never blur.

---

## 11. The services layer

`src/services/` holds one folder per bounded context, and each domain has a
service on **both** sides of the bridge.

### 11.1 `src/services/system/system.service.ts` — the main-process reference

```ts
export interface SystemService {
  getAppInfo(): AppInfo;
}

export function createSystemService(dependencies: { config: AppConfig }): SystemService;
```

The reference implementation of a main-process service: **an interface plus a
factory that takes its dependencies as arguments**. It can be constructed with
fakes in a test and swapped at the composition root without any consumer
changing.

It assembles `AppInfo` from `app.getName()`, `app.getVersion()`,
`process.platform`, `process.arch`, `process.versions`, and the injected config's
`environment`, `isPackaged` and `startedAt`.

This is the only Sprint 1 service with an implementation, and it deliberately
contains no business logic — it is infrastructure reporting, which is what makes
it appropriate for a foundation sprint.

### 11.2 `src/services/system/system.client.ts` — the renderer reference

```ts
export interface SystemClient {
  getAppInfo(): Promise<AppInfo>;
}

export function createSystemClient(): SystemClient {
  return {
    async getAppInfo() {
      return unwrapIpcResult(await getBridge().system.getAppInfo());
    },
  };
}
```

The layer the UI is allowed to talk to. Components never import `getBridge` and
never reference a channel name — they depend on this interface, so:

- the transport can change (IPC today, an HTTP call from a browser build
  tomorrow) without a single component changing;
- a test renders components against a plain object literal, with no Electron and
  no mocking framework.

### 11.3 `src/services/container.ts`

```ts
export interface AppServices {
  readonly system: SystemClient;
}
export function createAppServices(): AppServices {
  return Object.freeze({ system: createSystemClient() });
}
```

The renderer's dependency graph — the mirror image of the main-process
composition root, on the UI side of the bridge. One place where concrete clients
are constructed, with commented slots for Sprint 2's `order` and Sprint 3's
`printer`.

### 11.4 The reserved service folders

Six folders contain a README that is a genuine design document. Their key
constraints:

**`order/` (Sprint 2)** — `order.service.ts` (use cases), `order.rules.ts` (pure
domain rules, exhaustively unit tested), `order.client.ts`, `order.mapper.ts`.
Money is never a float. `createOrder` must never await the network. Every
mutation is idempotent by id, so a retry after a crash mid-service does not
duplicate an order. Totals are recomputed and persisted by the service, never
trusted from the renderer — the UI computes them for display, the service
computes them for the record.

**`sqlite/` (Sprint 2)** — the only place permitted to import the driver.
Documents the pragmas and why each matters: `journal_mode=WAL` so a report query
never blocks the cashier; `synchronous=FULL` because tills lose power and
`NORMAL` can lose the last transaction; `foreign_keys=ON` because it is off by
default in SQLite and without it referential integrity is decorative;
`busy_timeout=5000`. Also explains why a **synchronous** driver is correct here:
local reads are microseconds, promises would add event-loop scheduling latency
for nothing, synchronous calls make transactions genuinely atomic without an
async transaction manager, and it runs in the main process so it never blocks
the UI thread.

**`settings/` (Sprint 2)** — distinct from environment configuration: this is
what a restaurant changes during normal operation and which must survive an
application update. Always holds a valid local snapshot, so a till whose last
sync was a week ago still operates on last known-good values rather than
blocking or falling back to hard-coded defaults mid-service.

**`printer/` (Sprint 3)** — transport only; knows bytes, devices and queues,
never what a receipt says. Printing is asynchronous and never blocks order
completion: a jammed printer must not prevent an order being saved and paid. The
queue is durable in SQLite, so a crash between "order saved" and "receipt
printed" is recoverable. Reprint is a first-class operation rendering from the
stored order and stored template version.

**`receipt/` (Sprint 3)** — turns a stored order into a rendered document. Kept
separate from `printer/` because the two have different reasons to change: what
the receipt _says_ changes with the business, how bytes _reach_ the printer
changes with the hardware. Coupling them means a change of printer model risks
altering the tax display, which is a compliance problem.

**`sync/` (Sprint 4)** — states the rule it exists to protect: _the POS never
waits for sync, ever_. Outbox rather than diffing, because comparing two
databases after a week offline is slow and lossy. Idempotent by mutation id.
Exponential backoff **with jitter**, so fifty tills in a chain reconnecting after
a regional outage do not synchronise their retries into a thundering herd.
Connectivity detection deliberately does **not** use `navigator.onLine`, which
reports adapter link state rather than whether the backend is reachable. Sync
failures are invisible to the cashier.

### 11.5 `src/repositories/README.md`

The single most important boundary in the codebase, documented but not yet
populated.

```
OrderService ──depends on──▶ IOrderRepository   (this folder: an interface)
                                   ▲
                                   │ implements
                        SqliteOrderRepository   (src/database: the adapter)
```

This inversion is what makes the roadmap tractable:

| Future requirement          | Cost, because of this boundary                                                     |
| --------------------------- | ---------------------------------------------------------------------------------- |
| Cloud sync                  | A decorator that appends to the outbox after each write. `OrderService` unchanged. |
| Unit-testing order rules    | An in-memory `Map` implementing the interface. Millisecond tests, no fixtures.     |
| Swapping the storage engine | One new adapter folder. Zero service changes.                                      |
| Read replicas for reporting | A second implementation behind the same interface.                                 |

Rules: interfaces only; domain vocabulary only (`findUnpaidOrdersForShift`, not
`query(sql, params)` — a method that leaks SQL has leaked the adapter); no
transaction control (repositories participate in a transaction the service
opened); return domain objects, not rows.

### 11.6 `src/database/README.md`

The SQLite adapter's design, recorded before implementation.

**Migration policy.** Forward-only — a restaurant that has taken orders on a new
schema cannot be rolled back without losing them, so the recovery path is a
fix-forward migration plus a restore from backup. Applied automatically at
startup inside a single transaction; a till that fails to migrate must refuse to
start rather than run on a half-applied schema. Numbered and **immutable once
shipped**. The applied version is recorded in the database, so an update
skipping three releases still applies every intermediate migration in order.

**Schema principles** — UUIDv7 keys, integer minor units, UTC ISO-8601 as
`TEXT` (lexicographically sortable in SQLite), `updatedAt` on every synced table,
soft deletes on transactional tables because a voided order is an auditable
event rather than an absence of one.

**Backups.** Until a till has synced, its SQLite file is the only copy of a
trading day. Sprint 2 adds a scheduled `VACUUM INTO` snapshot to a second
physical location on the machine — before the cloud exists, that snapshot is the
only thing between a failed disk and a lost day's trading.

---

## 12. The renderer

### 12.1 `src/renderer.tsx` — entry point

```ts
import 'bootstrap/dist/css/bootstrap.min.css';
import '@/assets/styles/global.css';
```

**Import order is significant** and commented as such: Bootstrap's stylesheet
must be evaluated before the application stylesheet so local rules win on equal
specificity without needing `!important`.

Then a null-checked `getElementById('root')` — throwing a descriptive error
rather than letting `createRoot(null)` fail obscurely — and `createRoot().render()`
inside `<StrictMode>`.

### 12.2 `src/App.tsx`

```ts
const services = createAppServices();   // module scope, once, frozen

export function App(): ReactElement {
  return (
    <ServiceProvider services={services}>
      <RouterProvider router={router} />
    </ServiceProvider>
  );
}
```

Services are stateless facades over the bridge, so a single instance for the
lifetime of the window is correct — and a stable identity keeps it out of every
dependency array in the tree.

### 12.3 `src/config/env.ts`

The renderer's Zod-validated configuration, applying the same discipline as the
main process for the same reason: a missing `VITE_APP_NAME` should fail at boot
with a precise message, not render the string "undefined" on the login screen of
a live till.

Only build-time `VITE_*` values appear here — the renderer is sandboxed and has
no `process`, so run-time overrides are a main-process concern by construction.
Same explicit-member-access requirement and empty-string filtering as §8.3.
Exported as a frozen `env` object resolved once when the bundle is evaluated.

### 12.4 `src/store/service-context.ts` and `ServiceProvider.tsx`

**Deliberately two files.** Vite's Fast Refresh can only hot-replace a module
that exports components exclusively; mixing a context object into the provider
file silently degrades every edit in the app to a full page reload. ESLint's
`react-refresh/only-export-components` flagged this, and splitting the module is
the correct fix rather than suppressing the warning.

`ServiceContext` is created with `null` as its default rather than a stub
implementation, so rendering a component outside the provider fails loudly
instead of silently talking to something fake.

**Why context rather than module-level singletons:** a singleton imported
directly by a component welds that component to a concrete implementation, which
makes it untestable in isolation and impossible to render in a design review or
component workbench without booting Electron.

### 12.5 `src/hooks/use-services.ts`

```ts
export function useServices(): AppServices {
  const services = useContext(ServiceContext);
  if (services === null) throw new Error('useServices() was called outside of <ServiceProvider>.');
  return services;
}
```

Throws rather than returning `null`, so consumers get a non-nullable type. A
missing provider is a wiring bug that should never reach production, not a state
components need to handle.

### 12.6 `src/hooks/use-async-value.ts`

A minimal async-state hook exposing a **discriminated union**:

```ts
export type AsyncValue<TValue> =
  | { readonly status: 'loading' }
  | { readonly status: 'ready'; readonly value: TValue }
  | { readonly status: 'error'; readonly message: string };
```

**A union rather than `{ data, loading, error }`** because the latter permits
impossible states — `loading: true` alongside populated `data` — which is how
"flash of stale content" bugs get written. Here a component cannot read `value`
without having narrowed to `ready`.

**The reset happens during render, not in the effect.** ESLint's
`react-hooks/set-state-in-effect` correctly flagged an earlier version that
called `setState({status:'loading'})` in the effect body. The current
implementation compares the dependency array against the previous one and resets
during render:

```ts
if (!areDependenciesEqual(settledFor, dependencies)) {
  setSettledFor(dependencies);
  setState({ status: ASYNC_STATUS.LOADING });
}
```

This is React's documented way to adjust state in response to changed inputs:
the component re-runs immediately with the new state before anything is
committed, so the stale value is never painted. Calling `setState` from an
effect body would instead commit the old value first and then trigger a second
render pass to replace it.

`areDependenciesEqual` does an element-wise `Object.is` comparison, because
callers pass an array literal whose identity changes every render.

The effect uses an `active` flag in its cleanup, guarding both against setting
state after unmount and against a slow first request overwriting a faster
second one.

**Deliberately minimal** — no cache, no retry, no deduplication. A data-fetching
library is the right answer once there is server state to manage; today the only
async source is a local IPC call, and adding one now would be a dependency
carried for no benefit.

### 12.7 `src/hooks/use-app-info.ts`

```ts
export function useAppInfo(): AsyncValue<AppInfo> {
  const { system } = useServices();
  return useAsyncValue(() => system.getAppInfo(), [system]);
}
```

Three lines that hide the entire stack. The component knows only that a hook
returns an `AsyncValue<AppInfo>`.

### 12.8 `src/routes/paths.ts`

```ts
export const ROUTES = { ROOT: '/', LOGIN: '/login', DASHBOARD: '/dashboard' } as const;
export const PLANNED_ROUTES = {
  ORDERS: '/orders',
  RECEIPTS: '/receipts',
  SETTINGS: '/settings',
} as const;
```

No magic strings. A mistyped literal in `<Navigate to="/dashbaord" />` is
invisible until a cashier hits it; a mistyped `ROUTES.DASHBAORD` fails to
compile.

`PLANNED_ROUTES` is kept separate so the navigation shell can render future
modules as disabled entries without them being reachable targets.

### 12.9 `src/routes/router.tsx`

```ts
export const router = createHashRouter([...routes]);
```

**`createHashRouter`, not `createBrowserRouter`** — and this is not a
preference. A packaged Electron renderer loads from `file://`, where the History
API has no server to resolve a deep path against; `createBrowserRouter` produces
a blank screen on reload or any direct navigation. Hash routing keeps the entire
route in the fragment, so it resolves identically under `file://` and under the
dev server.

Tree shape: a `RootLayout` at `/` carrying the `errorElement`, an index redirect
to the dashboard, a pathless `AuthLayout` branch containing `/login`, a pathless
`AppLayout` branch containing `/dashboard`, and a `*` catch-all. The two pathless
layout branches are where a session guard will wrap the operational area in one
place rather than per route.

### 12.10 Layouts

**`RootLayout.tsx`** — renders `<Outlet />`. Exists so the application has
exactly one place to mount tree-wide concerns: the error boundary today, and
later a session guard, a global toast host and an offline indicator, without
every layout repeating them.

**`AppLayout.tsx`** — chrome for operational screens: `Topbar`, `Sidebar`, and a
scrollable `<main>`. **A CSS grid rather than a Bootstrap row/column stack**,
because a till runs full-screen at a fixed size: the sidebar and top bar must
never scroll, and only the content region may. Bootstrap's fluid grid would let
the whole page scroll away, losing the navigation mid-service.

**`AuthLayout.tsx`** — chrome for unauthenticated screens. Deliberately shares
nothing with `AppLayout`: sign-in must not render navigation to screens the
operator cannot yet reach.

### 12.11 Components

**`components/layout/Sidebar.tsx`** — navigation declared as **data**, not
markup:

```ts
const NAVIGATION_ITEMS: readonly NavigationItem[] = [
  { label: 'Dashboard', to: ROUTES.DASHBOARD, icon: FiGrid },
  { label: 'Orders',    to: PLANNED_ROUTES.ORDERS, icon: FiClipboard, plannedForSprint: 2 },
  …
];
```

Data-driven so permissions filtering (`items.filter(canAccess)`) drops in later
without restructuring the component. Items with `plannedForSprint` render as a
non-navigable `<span>` with `aria-disabled`, a "Soon" badge and a tooltip, rather
than a `NavLink` — so the roadmap is visible but unreachable.

**`components/layout/Topbar.tsx`** — product name from validated config, a
module badge, a sign-out button, and a static "Offline-capable" indicator. That
indicator is present from Sprint 1 on purpose: "can this till still take
orders?" is the single most important thing an operator needs to see, and the
shell should have a home for it before there is a connectivity service to drive
it.

**`components/common/PageHeader.tsx`** — title, optional description, optional
actions slot.

### 12.12 Pages

**`LoginPage.tsx`** — a Bootstrap form with an explicit warning alert:
_"Placeholder screen. Credentials are not verified in Sprint 1 — any input opens
the dashboard."_ Submitting navigates to the dashboard. The file documents the
intended real implementation: an `AuthClient` from `useServices()`, calling an
`auth:sign-in` channel backed by a main-process `AuthService` that verifies a PIN
against the local SQLite staff table — with offline sign-in mandatory, because a
cashier must be able to start a shift with the internet down.

`SyntheticEvent<HTMLFormElement>` is used rather than the now-deprecated
`FormEvent`.

**`DashboardPage.tsx`** — two cards. The **Runtime information** card is not
decoration: rendering it exercises the entire architecture end to end, and if
any link in the chain is broken it shows the error instead of the data. It
handles all three `AsyncValue` states — a `Placeholder` skeleton with
`aria-busy`, a danger `Alert`, or a table of application name and version,
environment badge, platform, Electron/Chromium/Node versions, and start time
rendered through `formatLocal`. The **Module roadmap** card lists the four
upcoming modules with their sprint numbers.

**`NotFoundPage.tsx`** — 404 with a return-to-dashboard action, worded to
acknowledge that a screen may belong to an unreleased module.

**`ErrorPage.tsx`** — the route-level error boundary, using `useRouteError` and
narrowing across `isRouteErrorResponse`, `isAppError` and `Error`.

A till showing a blank white screen mid-service is indistinguishable from a
crashed machine, and staff will reboot it — losing whatever was in progress.
This boundary guarantees there is always something on screen, always an action,
and always a reference the operator can read out to support. It also reassures
explicitly that _"orders already saved on this terminal are unaffected"_.

`window.location.reload()` is a deliberate, commented exception to the "no
direct browser API" convention: recovering from a corrupted React tree requires
discarding it entirely, which is exactly what a reload does. In a packaged build
it reloads local assets from disk, so it works offline.

### 12.13 `src/types/global.d.ts` and `env.d.ts`

**`global.d.ts`** declares `window.rms` as `RmsBridge | undefined` — **optional
on purpose**. If the preload fails to load, this is `undefined`, and the type
system forces every call site to acknowledge that instead of crashing on
`undefined.system`. In practice `getBridge()` is the single place that does.

**`env.d.ts`** types the three build-time variables as `string | undefined`,
which is the truth: Vite substitutes `undefined` for an absent variable. Typing
them as `string` would hide missing configuration behind an implicit assertion —
exactly the failure the Zod schemas exist to catch.

### 12.14 `src/assets/styles/global.css`

Bootstrap supplies components; this file supplies layout and design tokens.

**Tokens as CSS custom properties**, not hard-coded values, so per-tenant
branding in Sprint 4 becomes a matter of overriding a handful of variables at
run time — no rebuild, no stylesheet fork per customer.

POS-specific choices, each commented:

- **`font-size: 16px` base** — a till is operated at arm's length on a glossy
  screen under kitchen lighting; 16px is the smallest comfortable base size.
- **`user-select: none` on `body`**, with `pre`, `code` and `.selectable` opting
  back in. Nothing in the UI needs copying, and stray selection during fast
  tapping only causes visual noise.
- **`overscroll-behavior: none`** — suppresses the elastic bounce that makes a
  kiosk feel like a web page.
- **`:focus-visible` with a 3px outline** — keyboard and accessibility support
  matter on a device operated under time pressure.
- **`.app-sidebar__link` padding of `0.7rem 0.85rem`** — these are touch
  targets, not mouse targets.
- **`.app-shell` as a fixed grid** where only `.app-content` scrolls.

Also styles the auth shell, page headers, the dashboard runtime table and module
rows, and the centred 404 / error message layout.

---

## 13. Documentation delivered

| File                              | Contents                                                                                                                                                                                                                                                                                                             |
| --------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `README.md`                       | Project overview, status, quick start, layout, commands, architecture diagram, security posture table                                                                                                                                                                                                                |
| `docs/architecture.md`            | The full reasoning: the constraint, Clean Architecture across the process boundary, monorepo rationale, folder-by-folder justification, the IPC contract, DI without a container, data decisions, validation, security, how it scales to KDS/waiter/sync/inventory/multi-tenant, and a table of deliberate omissions |
| `docs/development.md`             | Prerequisites, first run, commands, "where does my code go?", the five-step add-an-IPC-channel workflow, naming and code conventions, the `dependencies` vs `devDependencies` trap, environment variables, and seven troubleshooting entries drawn from problems actually hit during this sprint                     |
| `docs/adr/`                       | Index plus five decision records                                                                                                                                                                                                                                                                                     |
| `docs/sprint-1-implementation.md` | This document                                                                                                                                                                                                                                                                                                        |
| 15 folder READMEs                 | Design documents for each reserved area                                                                                                                                                                                                                                                                              |

**The ADRs** each record the constraint, the options genuinely considered, the
decision, and — importantly — the costs:

- **0001** Clean Architecture across the Electron process boundary
- **0002** SQLite as the offline source of truth
- **0003** A typed IPC contract with a narrow preload bridge
- **0004** pnpm monorepo with internal source packages
- **0005** UUIDv7 identifiers and integer minor units for money

The value is in the rejected options. A year from now someone will propose the
alternative; these answer "did we think about that?" without relying on memory.
ADRs are immutable once accepted — a changed decision gets a new record that
supersedes the old.

---

## 14. Defects found and fixed during verification

Four real problems surfaced only because the build was actually run, packaged
and launched rather than assumed correct.

### 14.1 The trusted-sender check rejected the application's own renderer

**Symptom.** Production launch logged, for every IPC call:

```
ERROR [ipc:system:get-app-info] Rejected IPC call from an untrusted sender
  senderUrl: 'file:///C:/…/out/renderer/index.html#/dashboard'
```

**Cause.** The check compared `parsed.origin === trusted || parsed.protocol === trusted`
against a trusted list of `['file://']`. For a file URL, `.origin` is the
**string `"null"`** and `.protocol` is `"file:"` — neither ever equals
`"file://"`. The dashboard would have shown a permanent error card in every
packaged build.

**Fix.** Extracted `renderer-trust.ts` as the single authority for both the
navigation guard and the IPC sender check — the logic had also been duplicated
in two files, which is how they would have drifted. `file:` URLs are now matched
by comparing the decoded pathname against the exact `index.html` the window
loads, which is tighter than trusting the scheme wholesale.

### 14.2 `app.asar` was 116.6 MB for a 1.3 MB application

**Symptom.** `package:dir` produced a 116.6 MB archive.

**Cause.** electron-builder copies everything in `dependencies` into the package.
React, React-DOM, react-bootstrap, react-icons, Bootstrap, react-router and Zod
were all listed there, and all are bundled by Vite — so a second, never-loaded
copy was being shipped. `react-icons` alone accounts for most of it.

**Fix.** Moved every bundled package to `devDependencies`, leaving `dependencies`
empty. **116.6 MB → 1.26 MB.** Documented in the file itself and in
`development.md`, because the correct configuration looks like a mistake.

### 14.3 `manualChunks` was silently ineffective

**Cause.** The object form of `manualChunks` matches package _entry points_.
React's actual implementation lives in `react-dom/cjs/react-dom.production.js`,
a different module id, so it escaped the group and landed in the application
chunk regardless.

**Fix.** Removed chunk splitting entirely. Vendor splitting preserves HTTP cache
entries across deploys, and there is no HTTP cache in an asar archive read over
`file://`; electron-builder diffs updates at block level, not per chunk. The
`chunkSizeWarningLimit` was raised with a comment explaining why the
network-oriented default does not apply.

### 14.4 `electron` was declared as a range

**Cause.** `"electron": "^38.0.0"`. electron-builder rejects a range because it
downloads platform binaries for one specific release.

**Fix.** Pinned to `38.8.6`. Correct independently of the tooling: the Electron
version fixes the ABI `better-sqlite3` will be rebuilt against, so it must be
identical on every machine.

### 14.5 Smaller items

- `IconType` imported from `react-icons/fi`, which declares but does not export
  it — corrected to the package root. Caught by typecheck.
- `no-console: ['error', { allow: [] }]` is schema-invalid in ESLint 9 (the
  array needs at least one entry); simplified to `'error'`.
- `@typescript-eslint/dot-notation` contradicted the tsconfig's
  `noPropertyAccessFromIndexSignature`; resolved with
  `allowIndexSignaturePropertyAccess: true`.
- `setState` inside an effect body in `useAsyncValue`, flagged by
  `react-hooks/set-state-in-effect`; rewritten as a render-phase reset.
- `ServiceProvider.tsx` exported both a context and a component, breaking Fast
  Refresh; split into two modules.
- `request: void` in the IPC contract rejected by `no-invalid-void-type`;
  changed to `undefined`, with `z.undefined()` on the validation side.
- ESLint 10 was initially installed but `eslint-plugin-react` supports only up
  to v9; pinned to v9 rather than run an unsupported combination.

### 14.6 One environment artefact, not a defect

The first launch attempt failed with
`Cannot read properties of undefined (reading 'requestSingleInstanceLock')`.
Cause: `ELECTRON_RUN_AS_NODE=1` was set in the shell inherited from the editor,
which makes `electron.exe` run as plain Node, so `require('electron')` returns a
path string rather than the API. Not an application bug — but common enough that
it is recorded in the `development.md` troubleshooting section.

---

## 15. What Sprints 2–4 add, and where

| Sprint | Work                                                                | Files touched                                                                                                                                                                                                                                  |
| ------ | ------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **2**  | SQLite connection, migrations, repositories, order taking, settings | `services/sqlite/`, `database/`, `repositories/`, `services/order/`, `services/settings/`; add `better-sqlite3` to `dependencies`; extend `contract.ts`, `channels.ts`, `bridge.ts`, `register-handlers.ts`, `container.ts`; add order screens |
| **3**  | Receipt rendering and thermal printing                              | `packages/receipt-templates/`, `services/receipt/`, `services/printer/`; durable print-job queue table                                                                                                                                         |
| **4**  | Cloud sync and the backend                                          | `services/sync/`, `repositories/outbox.repository.ts`, `apps/backend/`; multi-tenant `tenantId`                                                                                                                                                |

**Nothing already written needs restructuring for any of these.** Each addition
is a new folder plus entries in the contract file and the composition root —
which is the concrete test of whether the foundation was worth building.

### Deliberate omissions, and when they land

| Not done                   | Why, and when                                                                                                                                                                                                        |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `better-sqlite3` installed | Sprint 2. A native module adds a rebuild step to every `pnpm install`; the packaging side (`asarUnpack`, `npmRebuild`, `rebuild:native`) is already configured and `@electron/rebuild` already runs in the pipeline. |
| State management library   | Sprint 2's cart is one reducer scoped to one screen. Zustand is the intended choice _if_ genuine cross-screen client state appears.                                                                                  |
| Data-fetching library      | There is no server state. The only async source is a local IPC call.                                                                                                                                                 |
| File and crash logging     | Sprint 2. The `Logger` port exists; only the transport is missing, so no consumer changes.                                                                                                                           |
| Automated tests            | Not in the sprint brief. The architecture is built for them: services take injected dependencies, repositories will be interfaces, rules will be pure functions.                                                     |
| Continuous integration     | Not in the brief. `pnpm verify` is exactly the command a pipeline should run.                                                                                                                                        |
| Application icon           | `build/icon.ico` is absent, so electron-builder falls back to the stock Electron icon and warns. Branding is a product decision, not a foundation one; the slot and the code-signing variables are documented.       |

---

## 16. Appendix — complete file index

### Root (13 files)

| File                                               | Purpose                                                  |
| -------------------------------------------------- | -------------------------------------------------------- |
| `pnpm-workspace.yaml`                              | Workspace members + dependency catalog                   |
| `package.json`                                     | Orchestration scripts, engines, pnpm build allowlist     |
| `pnpm-lock.yaml`                                   | Locked dependency graph                                  |
| `.npmrc`                                           | hoisted linker, shell emulator, peer/resolution policy   |
| `tsconfig.base.json`                               | Shared strict compiler baseline                          |
| `eslint.config.js`                                 | Type-aware linting + architectural import zones          |
| `.prettierrc.json`, `.prettierignore`              | Formatting                                               |
| `.editorconfig`                                    | Editor-level whitespace and encoding                     |
| `.gitignore`, `.gitattributes`                     | VCS hygiene, LF normalisation, SQLite exclusion          |
| `.vscode/extensions.json`, `.vscode/settings.json` | Recommended extensions, format-on-save, workspace TS SDK |
| `README.md`                                        | Project entry point                                      |

### `packages/shared-types` (10 files)

`package.json`, `tsconfig.json`, `src/index.ts`, `src/common/result.ts`,
`src/errors/error-codes.ts`, `src/system/app-info.ts`, `src/ipc/contract.ts`,
`src/ipc/channels.ts`, `src/ipc/envelope.ts`, `src/ipc/bridge.ts`

### `packages/shared-utils` (7 files)

`package.json`, `tsconfig.json`, `src/index.ts`, `src/result/result.ts`,
`src/errors/app-error.ts`, `src/id/id.ts`, `src/time/clock.ts`

### `packages/receipt-templates` (4 files)

`package.json`, `tsconfig.json`, `src/index.ts`, `README.md` — Sprint 3 scaffold

### `apps/` non-POS (7 files)

`backend/{package.json, tsconfig.json, src/index.ts, README.md}`,
`kitchen-display/README.md`, `waiter-app/README.md`, `admin-panel/README.md`

### `apps/pos-desktop` — configuration (11 files)

`package.json`, `tsconfig.json`, `tsconfig.node.json`, `tsconfig.web.json`,
`electron.vite.config.ts`, `electron-builder.yml`, `index.html`, `.env.example`,
`.env` (local, git-ignored), `build/README.md`,
`build-plugins/content-security-policy.ts`, `README.md`

### `apps/pos-desktop/src` — main process (12 files)

| File                                        | Role                                                  |
| ------------------------------------------- | ----------------------------------------------------- |
| `electron/main/index.ts`                    | Entry point, single-instance lock, fatal-error dialog |
| `electron/main/composition-root.ts`         | Dependency wiring                                     |
| `electron/main/config/env.ts`               | Zod-validated environment                             |
| `electron/main/config/app-config.ts`        | Frozen run configuration + trust policy               |
| `electron/main/logging/logger.ts`           | Logging port                                          |
| `electron/main/logging/console-logger.ts`   | Console adapter                                       |
| `electron/main/paths.ts`                    | Preload / renderer path resolution                    |
| `electron/main/security/renderer-trust.ts`  | Single authority on trusted renderer URLs             |
| `electron/main/security/security-policy.ts` | Navigation, popup, webview, permission guards         |
| `electron/main/window/window-defaults.ts`   | Secure `webPreferences`, sizing                       |
| `electron/main/window/main-window.ts`       | Window lifecycle controller                           |
| `electron/main/lifecycle/app-lifecycle.ts`  | Electron lifecycle wiring                             |

### `apps/pos-desktop/src` — preload and IPC (6 files)

`electron/preload/index.ts`, `electron/preload/bridge.ts`,
`ipc/main/ipc-router.ts`, `ipc/main/register-handlers.ts`,
`ipc/main/handlers/system.handlers.ts`, `ipc/renderer/ipc-client.ts`

### `apps/pos-desktop/src` — services (10 files)

`services/container.ts`, `services/system/system.service.ts`,
`services/system/system.client.ts`, `services/README.md`, and README-only
scaffolds for `order/`, `sqlite/`, `settings/`, `printer/`, `receipt/`, `sync/`

### `apps/pos-desktop/src` — renderer (20 files)

`renderer.tsx`, `App.tsx`, `config/env.ts`, `routes/paths.ts`,
`routes/router.tsx`, `layouts/{RootLayout, AppLayout, AuthLayout}.tsx`,
`pages/{LoginPage, DashboardPage, NotFoundPage, ErrorPage}.tsx`,
`components/layout/{Sidebar, Topbar}.tsx`, `components/common/PageHeader.tsx`,
`hooks/{use-services, use-async-value, use-app-info}.ts`,
`store/service-context.ts`, `store/ServiceProvider.tsx`,
`types/{global, env}.d.ts`, `assets/styles/global.css`

### `apps/pos-desktop/src` — reserved (5 READMEs)

`repositories/`, `database/`, `store/`, `utils/`, `assets/`

### `docs/` (9 files)

`architecture.md`, `development.md`, `sprint-1-implementation.md`,
`adr/README.md`, `adr/0001`–`adr/0005`

---

## 17. Closing summary

Sprint 1 delivers a foundation whose central property is that **the
architectural rules cannot be broken by accident**:

- The renderer cannot reach SQLite, because `sandbox: true` means the driver
  does not exist in that process.
- Main-process code cannot use `document`, because its tsconfig has no DOM lib.
- Renderer code cannot use `node:fs`, because its tsconfig has no Node types.
- Either direction crossing the boundary by import fails ESLint with a message
  naming the correct alternative — verified with a probe file.
- An IPC channel cannot be added without the compiler forcing the contract, the
  constants, the bridge, the handler and the client to agree.
- A malformed environment variable fails the launch with a native dialog rather
  than surfacing as wrong behaviour during service.
- An unvalidated IPC payload cannot reach a handler.
- A raw exception cannot leak a file path or SQL fragment to the renderer.

Every one of those was tested, not assumed. The build runs, the dev server runs,
the packaged `.exe` runs, the IPC round-trips in all three, and `app.asar` is
1.26 MB.

What remains is to fill in the folders — which is exactly what a foundation
sprint should leave behind.
