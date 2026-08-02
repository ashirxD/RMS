# Development guide

Daily workflow, conventions and troubleshooting.

---

## Prerequisites

| Tool                      | Version      | Notes                                                                |
| ------------------------- | ------------ | -------------------------------------------------------------------- |
| Node.js                   | ≥ 20.19      | Enforced by `engines`.                                               |
| pnpm                      | ≥ 10         | `npm install -g pnpm`                                                |
| Git                       | any recent   |                                                                      |
| Visual Studio Build Tools | C++ workload | **Sprint 2 onwards**, to compile `better-sqlite3`. Not needed today. |

## First run

```bash
pnpm install
cp apps/pos-desktop/.env.example apps/pos-desktop/.env
pnpm dev
```

`pnpm install` must be run at the repository root. Installing inside an
individual package skips the workspace links and produces
`Cannot find module '@rms/shared-types'`.

---

## Commands

All run from the repository root.

| Command                             | Purpose                                                              |
| ----------------------------------- | -------------------------------------------------------------------- |
| `pnpm dev`                          | Vite dev server, main/preload watch builds, Electron with hot reload |
| `pnpm build`                        | Type-check, then build all three bundles into `out/`                 |
| `pnpm preview`                      | Run the production build without packaging                           |
| `pnpm package:win`                  | Windows NSIS installer into `apps/pos-desktop/release/<version>/`    |
| `pnpm typecheck`                    | `tsc --noEmit` for every package                                     |
| `pnpm lint` / `pnpm lint:fix`       | ESLint                                                               |
| `pnpm format` / `pnpm format:check` | Prettier                                                             |
| **`pnpm verify`**                   | **format check + lint + typecheck. Run before every commit.**        |
| `pnpm clean`                        | Remove build output                                                  |

Target one package with `--filter`:

```bash
pnpm --filter @rms/pos-desktop build
```

---

## Where does my code go?

| I am writing…                 | It goes in                                                 |
| ----------------------------- | ---------------------------------------------------------- |
| A React screen                | `src/pages/`                                               |
| A reusable UI element         | `src/components/`                                          |
| Data access for a component   | A hook in `src/hooks/`, calling a `*.client.ts`            |
| A business rule               | `src/services/<domain>/<domain>.rules.ts` (main process)   |
| A use case                    | `src/services/<domain>/<domain>.service.ts` (main process) |
| A SQL query                   | `src/database/repositories/` — nowhere else                |
| A type two apps need          | `packages/shared-types`                                    |
| A helper two apps need        | `packages/shared-utils`                                    |
| A helper only the POS needs   | `apps/pos-desktop/src/utils/`                              |
| Anything touching the printer | `src/services/printer/`                                    |

If a decision is not obvious, the folder's README states its rules.

---

## Adding an IPC channel

The one workflow worth memorising. Five steps, and the compiler enforces four of
them.

**1. Declare the contract** — `packages/shared-types/src/ipc/contract.ts`

```ts
export interface IpcContract {
  'system:get-app-info': { readonly request: undefined; readonly response: AppInfo };
  'order:create': { readonly request: CreateOrderInput; readonly response: Order };
}
```

Use `request: undefined` for a channel that takes no payload.

**2. Add the constant** — `packages/shared-types/src/ipc/channels.ts`

```ts
export const IPC_CHANNELS = {
  SYSTEM_GET_APP_INFO: 'system:get-app-info',
  ORDER_CREATE: 'order:create',
} as const satisfies Readonly<Record<string, IpcChannel>>;
```

**3. Extend the bridge** — `packages/shared-types/src/ipc/bridge.ts`, then
implement it in `src/electron/preload/bridge.ts`. Named methods only; never
expose a generic `invoke`.

**4. Register a handler** — `src/ipc/main/handlers/<domain>.handlers.ts`

```ts
router.register(IPC_CHANNELS.ORDER_CREATE, createOrderSchema, (payload, context) =>
  dependencies.orderService.create(payload, context.correlationId),
);
```

The Zod schema is mandatory. The router handles validation, sender verification,
error flattening and timing — the handler contains only the service call.

**5. Expose it to the UI** — add a method to `<domain>.client.ts` and register
the client in `src/services/container.ts`.

Miss step 2, 3, 4 or 5 and the build fails.

---

## Conventions

### Naming

| Kind                 | Convention                | Example                            |
| -------------------- | ------------------------- | ---------------------------------- |
| React components     | `PascalCase.tsx`          | `DashboardPage.tsx`                |
| Everything else      | `kebab-case.ts`           | `use-app-info.ts`, `app-config.ts` |
| Main-process service | `<domain>.service.ts`     | `order.service.ts`                 |
| Renderer facade      | `<domain>.client.ts`      | `order.client.ts`                  |
| IPC channel          | `<domain>:<verb-noun>`    | `order:create`                     |
| Type parameters      | Descriptive, `T`-prefixed | `TValue`, `TChannel`               |

The `.service.ts` / `.client.ts` suffixes are not cosmetic — ESLint uses them to
enforce the process boundary.

### Code rules

- **No `any`.** Six ESLint rules enforce this from every direction. Use
  `unknown` and narrow.
- **No `enum`.** Use a `const` object with `as const`; enums emit runtime code
  and are not structurally typed. Lint-enforced.
- **No magic strings.** Channels come from `IPC_CHANNELS`, routes from `ROUTES`,
  error codes from `APP_ERROR_CODES`.
- **Explicit return types** on exported functions.
- **`interface` over `type`** for object shapes.
- **Never drop a promise.** `no-floating-promises` is an error. Mark
  intentional fire-and-forget with `void`.
- **Inject dependencies.** A service that reaches for a global cannot be tested.

### Comments

Explain _why_, not _what_. The code says what it does; the comment should say
what a future reader could not reconstruct — the constraint, the trade-off, the
non-obvious failure mode being avoided.

---

## `dependencies` vs `devDependencies` in the POS package

This one is counter-intuitive and will look like a mistake. It is not.

**electron-builder copies everything in `dependencies` into the shipped
`app.asar`. `devDependencies` are excluded.**

Vite bundles both the renderer _and_ the main process, so React, Bootstrap,
react-icons, react-router and Zod are all **build-time** dependencies — their
code is already inside `out/`. Listing them under `dependencies` ships a second,
never-loaded copy: it inflated `app.asar` from 1.3 MB to **116 MB**, almost all
of it `react-icons`.

| A package belongs in… | When                                                                                       |
| --------------------- | ------------------------------------------------------------------------------------------ |
| `devDependencies`     | It gets bundled. This is nearly everything.                                                |
| `dependencies`        | It must be `require`d from disk at runtime and _cannot_ be bundled — i.e. a native module. |

Today `dependencies` is empty. Sprint 2 adds `better-sqlite3` to it, and
`externalizeDepsPlugin` will externalise it automatically so Electron loads the
compiled `.node` binary at runtime.

Verify with `pnpm --filter @rms/pos-desktop package:dir` and check the size of
`release/<version>/win-unpacked/resources/app.asar`. A few MB is right; tens of
MB means something bundled has leaked into `dependencies`.

---

## Environment variables

Two kinds, and confusing them is a security bug.

| Prefix        | Read at                 | Visible to                | Use for                     |
| ------------- | ----------------------- | ------------------------- | --------------------------- |
| `VITE_*`      | Build time, renderer    | Anyone with the installer | Product name, feature flags |
| `MAIN_VITE_*` | Build time, main        | Anyone with the installer | Default log level           |
| `RMS_*`       | **Run time**, main only | The machine's environment | On-site overrides           |

**Never put a secret in a `VITE_*` or `MAIN_VITE_*` variable** — they are
inlined into the bundle as string literals.

All three are validated by Zod at startup. To add one: declare it in
`.env.example`, type it in `src/types/env.d.ts`, and add it to the relevant Zod
schema (`src/electron/main/config/env.ts` or `src/config/env.ts`).

---

## Troubleshooting

### `Cannot find module '@rms/shared-types'`

Workspace links are missing. Run `pnpm install` **at the repository root**.

### Changes to a `packages/*` file are not picked up

Those packages are consumed as source, so this should never need a rebuild. If
it happens, restart the dev server — Vite occasionally caches a linked package's
module graph after a rename.

### The window opens blank

Check the terminal for `Renderer failed to load`. Then open DevTools
(`MAIN_VITE_OPEN_DEVTOOLS=true`) and look at the console. A CSP violation
reported there means `build-plugins/content-security-policy.ts` needs the new
source allowed — deliberately, so that widening the policy is an explicit act.

### Every IPC call returns `IPC_UNTRUSTED_SENDER`

The renderer is being served from somewhere the main process does not trust.
Check the `Security policy installed` log line: in development it should show
the dev server origin, in a built run the `file:` URL of `out/renderer/index.html`.
`src/electron/main/security/renderer-trust.ts` is the single authority.

### `window.rms is undefined`

The preload script failed to load. Confirm `out/preload/index.js` exists and is
CommonJS — `sandbox: true` cannot load an ESM preload. Adding `"type": "module"`
to `apps/pos-desktop/package.json` causes exactly this.

### Electron exits immediately with `Cannot read properties of undefined (reading 'app')`

`ELECTRON_RUN_AS_NODE=1` is set in the shell, which makes `electron.exe` run as
plain Node so `require('electron')` returns a path string instead of the API.
Some editor-integrated terminals set it. Unset it and relaunch.

### Native module errors (Sprint 2 onwards)

```bash
pnpm --filter @rms/pos-desktop rebuild:native
```

Required after installing `better-sqlite3` and after any Electron version bump.

---

## Before you commit

```bash
pnpm verify
```

Format check, lint and type-check for the whole workspace. This is exactly what
a CI pipeline should run.
