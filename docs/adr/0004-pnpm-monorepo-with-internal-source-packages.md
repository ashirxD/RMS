# 0004 — pnpm monorepo with internal source packages

**Status:** Accepted · Sprint 1

## Context

The platform will eventually be five applications — POS, backend, kitchen
display, waiter app, admin panel — all reasoning about the same objects: an
`Order`, an `OrderLine`, a `PaymentMethod`, a sync envelope.

Those definitions must not drift. Drift in a sync protocol corrupts restaurant
data, and it does so silently, in production, at a customer site.

## Options considered

**A. Separate repositories, shared types published to a private registry.**
Rejected. Every contract change becomes publish-then-bump across five
repositories, so in practice consumers lag and drift is normal rather than
exceptional.

**B. Monorepo where packages are built to `dist/` and consumed as build output.**
Correct but heavy: build ordering, watch-mode orchestration, stale `dist/`
directories, and a tool (Turborepo or Nx) to manage it. That is infrastructure
to maintain before the first order is taken.

**C. Monorepo where internal packages are consumed as TypeScript source.**
_Chosen._

## Decision

A pnpm workspace with `apps/*` and `packages/*`.

**Internal packages export source.** Each `packages/*/package.json` declares
`"exports": { ".": "./src/index.ts" }`. Every consumer is a bundler (Vite,
Rollup, esbuild) or a type-checker, so raw TypeScript is exactly what they want.
No build step, no build ordering, no stale output, and cross-package edits
hot-reload instantly.

**A dependency catalog.** Versions that must be identical everywhere —
TypeScript, Zod, dayjs, uuid — are declared once in `pnpm-workspace.yaml` and
referenced as `"typescript": "catalog:"`.

**Future apps are directories with a README**, not empty workspace packages. An
empty package slows every install for no benefit, and the README carries the
constraints the app must inherit when work starts.

**`node-linker=hoisted`.** Electron's native-module tooling (electron-builder,
`@electron/rebuild`, node-gyp) resolves by walking a flat `node_modules` tree,
which pnpm's default isolated layout breaks. This matters from Sprint 2 when
`better-sqlite3` must be rebuilt against Electron's ABI.

## Consequences

**Positive**

- A breaking change to a shared type fails compilation in every consumer
  immediately, at author time.
- No build orchestration tool to install, configure or upgrade.
- One `pnpm install`; the content-addressed store means five apps sharing
  Electron and React cost disk once.

**Negative**

- **`externalizeDepsPlugin` must exclude the workspace packages**, or the main
  bundle would `require()` TypeScript source at runtime. One line of
  configuration, but a non-obvious one — it is commented in
  `electron.vite.config.ts`.
- **Every consumer must be able to compile TypeScript.** True today. When the
  backend needs a published artefact, a build step is added to that one package.
- **`node-linker=hoisted` forfeits pnpm's protection against phantom
  dependencies** — a package can import something it does not declare. Accepted
  because the native-module tooling requires it, and partially offset by the
  ESLint import zones and per-target tsconfigs.
- Type-checking is slightly slower, since each consumer re-checks the shared
  source rather than reading a `.d.ts`. Unmeasurable at this size.

**Neutral**

- Project references and `composite` were skipped. They conflict with
  source-consumed packages (`rootDir` cannot span the workspace) and would
  reintroduce the build-ordering problem this decision avoids.
