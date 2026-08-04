# Restaurant RMS

An offline-first Restaurant Management System. The first module is a Windows
point-of-sale terminal that takes orders and prints receipts, backed by local
SQLite, with cloud synchronisation added later.

> **The defining constraint.** The till must take orders and print receipts with
> the internet down, the LAN down, and the backend permanently unreachable.
> SQLite on the machine is the source of truth. The cloud is a replica.

---

## Status

**Sprint 2 — local data foundation. Complete.**

The application starts, opens SQLite, migrates, verifies, seeds when empty, and
loads settings and menu before the window appears. There is still **no order
taking and no printing** — those are Sprint 3.

| Sprint | Scope                                                                                                                                   | State |
| ------ | --------------------------------------------------------------------------------------------------------------------------------------- | ----- |
| **1**  | Foundation: Electron + React + TypeScript + Vite, monorepo, tooling, typed IPC bridge, secure Electron configuration, application shell | Done  |
| **2**  | SQLite, migrations, repositories, domain layer, seeding, backup/restore, health checks, settings and menu screens                       | Done  |
| 3      | Order engine, receipt rendering and thermal printing                                                                                    | Next  |
| 4      | Cloud synchronisation and the multi-tenant backend                                                                                      | —     |

Sprint 2's reasoning, including the seven blockers an adversarial design review
caught before migration 0001 shipped, is in
[docs/sprint-2-design.md](docs/sprint-2-design.md).

---

## Quick start

Requires **Node ≥ 20.19** and **pnpm ≥ 10**.

```bash
pnpm install
cp apps/pos-desktop/.env.example apps/pos-desktop/.env
pnpm dev
```

`pnpm dev` starts the Vite dev server, builds the main and preload bundles, and
launches Electron with hot reload on all three.

---

## Repository layout

```
restaurant-rms/
├─ apps/
│  ├─ pos-desktop/        Windows POS terminal            (Sprint 1 — active)
│  ├─ backend/            Sync API and multi-tenancy      (Sprint 4 — scaffold)
│  ├─ kitchen-display/    Kitchen ticket screen           (reserved)
│  ├─ waiter-app/         Table-side ordering tablet      (reserved)
│  └─ admin-panel/        Owner and head-office console   (reserved)
├─ packages/
│  ├─ shared-types/       Cross-process and cross-app contracts
│  ├─ shared-utils/       Pure helpers: Result, ids, time
│  └─ receipt-templates/  Printer-agnostic receipt layouts (Sprint 3 — scaffold)
└─ docs/
   ├─ architecture.md     How the system is put together, and why
   ├─ development.md      Daily workflow, conventions, troubleshooting
   └─ adr/                Architecture decision records
```

Every reserved directory contains a README explaining what belongs there and
which constraints it inherits. Read those before starting work in one.

---

## Commands

Run from the repository root.

| Command                             | Purpose                                                   |
| ----------------------------------- | --------------------------------------------------------- |
| `pnpm dev`                          | Run the POS with hot reload                               |
| `pnpm build`                        | Type-check, then build all three Electron bundles         |
| `pnpm preview`                      | Run the production build without packaging                |
| `pnpm package:win`                  | Produce a Windows NSIS installer                          |
| `pnpm typecheck`                    | Type-check every package                                  |
| `pnpm lint` / `pnpm lint:fix`       | ESLint across the workspace                               |
| `pnpm format` / `pnpm format:check` | Prettier                                                  |
| `pnpm verify`                       | Format check + lint + typecheck. Run before every commit. |

---

## Architecture in one diagram

The Electron process boundary is a hard privilege boundary, and the architecture
is built around it.

```
┌─ RENDERER (sandboxed Chromium — no Node, no filesystem, no database) ─┐
│  React components                                                     │
│        ↓                                                              │
│  Renderer services   *.client.ts   — thin typed facades               │
│        ↓                                                              │
│  IPC client                                                           │
└───────────────────────────────┬───────────────────────────────────────┘
                          contextBridge
                       (the only door)
┌───────────────────────────────┴───────────────────────────────────────┐
│  IPC router          — sender check, Zod validation, error flattening │
│        ↓                                                              │
│  Application services  *.service.ts  — use cases and business rules   │
│        ↓                                                              │
│  Repository ports    — interfaces, in domain vocabulary               │
│        ↓                                                              │
│  Adapters            SQLite  │  Thermal printer  │  Cloud sync        │
└─ MAIN PROCESS (Node privileges) ──────────────────────────────────────┘
```

The UI cannot reach SQLite. Not by convention — `sandbox: true` and
`nodeIntegration: false` mean the database driver does not exist in that
process, and ESLint import zones fail the build if anyone tries.

Full reasoning: [docs/architecture.md](docs/architecture.md).

---

## Security posture

| Control           | Setting                                                   |
| ----------------- | --------------------------------------------------------- |
| Context isolation | Enabled                                                   |
| Node integration  | Disabled (renderer, workers and subframes)                |
| OS sandbox        | Enabled                                                   |
| Preload surface   | Named methods only — no generic `invoke` pipe             |
| IPC payloads      | Zod-validated before any handler runs                     |
| IPC senders       | Verified against the one trusted renderer document        |
| Navigation        | Blocked to anything but the renderer; popups denied       |
| Permissions       | All denied by default                                     |
| CSP               | Strict in production; no `unsafe-eval`, no inline scripts |

---

## Licence

UNLICENSED — proprietary commercial software. All rights reserved.
