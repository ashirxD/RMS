# 0001 — Clean Architecture across the Electron process boundary

**Status:** Accepted · Sprint 1

## Context

The brief specifies Clean Architecture with the layering
`UI → Application Services → Repositories → SQLite / Printer / Cloud`, and
requires that the UI never access SQLite, never print directly, and never call
the backend.

Electron complicates this: an application is two operating-system processes. The
renderer is a Chromium process; the main process is Node. Securing the renderer
(`contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`) means it
_physically cannot_ load a native module or open a file. So the layer diagram
has a hard privilege boundary running through its middle, and the architecture
has to acknowledge where that boundary falls.

## Options considered

**A. All logic in the renderer, main process as a thin RPC shim.**
Familiar to web developers and keeps everything in one place. Rejected: it
requires either disabling sandboxing (unacceptable) or proxying every database
call individually, which produces a chatty, leaky interface where the renderer
knows the schema. It also puts business rules in the process most exposed to
untrusted content.

**B. Logic in the main process; renderer is presentation only.** _Chosen._

**C. A third "core" package imported by both processes.**
Attractive for testability, but the order rules need the repository, the
repository needs SQLite, and SQLite cannot exist in the renderer — so the core
would fracture along the same line anyway, with an extra package boundary to
maintain.

## Decision

Business logic lives in the main process. The renderer holds presentation state.
Each domain has two services:

- `<domain>.service.ts` — main process. The use case. Depends on repository
  ports, a `Logger` and a `Clock`, never on Electron or SQLite directly.
- `<domain>.client.ts` — renderer. A thin typed facade over the preload bridge.
  No rules.

The boundary is enforced three times over:

1. **The OS** — `sandbox: true` means `require('better-sqlite3')` does not exist
   in the renderer.
2. **The type system** — `tsconfig.node.json` omits the `DOM` lib;
   `tsconfig.web.json` omits `@types/node`.
3. **ESLint import zones** — a renderer file importing `electron`,
   `better-sqlite3`, `**/repositories/**`, `**/database/**` or any `*.service`
   fails the build, with a message naming the correct alternative. The reverse
   is blocked too.

## Consequences

**Positive**

- The central rule is guaranteed by the kernel, not by code review.
- Services are plain functions over injected interfaces, so they unit test
  without Electron.
- A violation surfaces as a lint error while typing, not as a blank screen after
  packaging.

**Negative**

- Every UI-visible capability needs an IPC channel — five steps rather than a
  direct call. Mitigated by making the workflow explicit
  ([development.md](../development.md)) and by having the compiler catch four of
  the five.
- Two service files per domain is more ceremony than one.
- Developers new to Electron must internalise the process split before they can
  be productive. This is the cost of the security posture, not of this decision.

**Neutral**

- Moving off Electron later would require rewriting `electron/` and `ipc/` only.
