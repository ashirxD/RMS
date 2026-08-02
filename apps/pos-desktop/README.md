# @rms/pos-desktop

The point-of-sale terminal. A Windows Electron application that takes orders and
prints receipts, backed by local SQLite.

**Sprint 1 status:** application foundation only. No order management, no
printing, no SQLite queries.

## Run it

```bash
pnpm install            # from the repository root
cp .env.example .env
pnpm --filter @rms/pos-desktop dev
```

## Layout

```
apps/pos-desktop/
├─ index.html                  Renderer entry document
├─ electron.vite.config.ts     Three build targets: main, preload, renderer
├─ electron-builder.yml        Windows NSIS packaging
├─ build/                      Installer assets (icons)
├─ build-plugins/              Vite plugins — currently CSP injection
└─ src/
   ├─ electron/
   │  ├─ main/                 Composition root, window, security, config, logging
   │  └─ preload/              contextBridge surface — the only door
   ├─ ipc/
   │  ├─ main/                 Router + handlers (controllers)
   │  └─ renderer/             Typed client
   ├─ services/<domain>/       *.service.ts (main) + *.client.ts (renderer)
   ├─ repositories/            Repository ports — interfaces only
   ├─ database/                SQLite adapter
   ├─ components/ pages/ layouts/ hooks/ store/ routes/ config/ assets/
   ├─ types/ utils/
   ├─ App.tsx  renderer.tsx
```

Every reserved folder has a README stating what belongs in it and why. Read it
before adding files there.

## Two processes, one `src/`

Files under `src/` run in one of two processes with very different privileges:

|                             | Main process                    | Renderer                               |
| --------------------------- | ------------------------------- | -------------------------------------- |
| Node APIs                   | Yes                             | No                                     |
| SQLite, printer, filesystem | Yes                             | Never                                  |
| React                       | Never                           | Yes                                    |
| Type-check config           | `tsconfig.node.json` (no `DOM`) | `tsconfig.web.json` (no `@types/node`) |
| Naming                      | `*.service.ts`                  | `*.client.ts`                          |

ESLint fails the build if code from one reaches into the other. If a lint error
tells you an import is not allowed, the message names the correct alternative —
that is the architecture talking, not a misconfiguration.

## Scripts

| Script           | Purpose                                                  |
| ---------------- | -------------------------------------------------------- |
| `dev`            | Dev server + Electron with hot reload                    |
| `build`          | Type-check, then build all three bundles into `out/`     |
| `preview`        | Run the production build unpackaged                      |
| `typecheck`      | Both tsconfigs                                           |
| `package:win`    | NSIS installer into `release/<version>/`                 |
| `package:dir`    | Unpacked build, for quick packaging checks               |
| `rebuild:native` | Rebuild native modules against Electron's ABI (Sprint 2) |
| `clean`          | Remove `out/` and `release/`                             |

## Further reading

- [Architecture](../../docs/architecture.md) — how it fits together and why
- [Development guide](../../docs/development.md) — workflow, conventions, troubleshooting
- [ADRs](../../docs/adr/) — the decision record
