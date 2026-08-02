# 0003 — A typed IPC contract with a narrow preload bridge

**Status:** Accepted · Sprint 1

## Context

Every capability the UI needs crosses the process boundary
([ADR 0001](0001-clean-architecture-across-the-electron-process-boundary.md)),
so IPC is effectively the application's public API. It is also its primary
attack surface: anything reachable from `window` is reachable by any script
running in the renderer, including one that arrives through a compromised npm
dependency.

Two problems must be solved together — keeping both sides of the boundary in
type agreement, and keeping the reachable surface minimal.

## Options considered

**A. `ipcRenderer.invoke` exposed directly, string channels.**
Rejected. No type safety, and the renderer can call any registered channel.

**B. A generic `window.rms.invoke(channel, payload)` with a channel allowlist.**
Tempting — one preload method serves every future channel. Rejected: an
allowlist still grants the renderer access to _all_ allowlisted channels, so a
compromised dependency reaches every capability the app has. The preload is
supposed to be the narrow point.

**C. A shared contract type plus named bridge methods.** _Chosen._

## Decision

**One contract file.** `packages/shared-types/src/ipc/contract.ts` maps each
channel to its request and response types. Main, preload and renderer all derive
from it, so a mismatch fails compilation in three places at once.

**Channel names as constants.** `IPC_CHANNELS` is validated against the contract
with `satisfies`, so renaming a contract key breaks the constants file. No
channel string is typed inline anywhere.

**Named bridge methods.** The preload exposes
`window.rms.system.getAppInfo()` — not a generic pipe. The reachable surface is
exactly what the UI needs and no more. The bridge object is frozen at every
level.

**Errors as values.** `ipcRenderer.invoke` rejects with a string-mangled `Error`
that has lost its type, code and cause, so rejection is unusable as an error
channel. Every handler resolves with `Result<T, SerializedError>` carrying a
closed-union error code the UI can branch on exhaustively. Raw exception text
never crosses — it can leak absolute paths and SQL fragments — so unrecognised
throwables are reduced to a generic message while the full error stays in the
main-process log.

**Cross-cutting concerns in the router.** `createIpcRouter` wraps
`ipcMain.handle` with sender verification, mandatory Zod validation, error
flattening, correlation ids and timing. Handlers contain only a service call.

## Consequences

**Positive**

- A channel cannot be added without the compiler forcing every side to agree.
- The full list of privileged capabilities is one file — the question a security
  review actually asks.
- Adding rate limiting, an audit trail or a permission check is a change to one
  file, not to every handler.
- Correlation ids make a single user action traceable end to end.

**Negative**

- Five steps to add a channel. Four are compiler-enforced, and the workflow is
  documented, but it is more ceremony than calling a function.
- The preload grows by one method per capability. That is the point, but it does
  mean the file is touched often.
- `Result` at the boundary and exceptions inside the renderer is two error
  idioms in one codebase. `unwrapIpcResult()` marks the conversion point
  explicitly; the envelope exists to survive the boundary, not to be carried
  forever.

**Neutral**

- Zod validation costs microseconds per call, irrelevant against IPC overhead.
