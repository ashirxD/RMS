# `services/sqlite`

**Sprint 2. Reserved.**

Owns the `better-sqlite3` connection: opening it, configuring it, running
migrations, and exposing a transaction helper. It is the only place in the
codebase permitted to import the driver.

## Planned contents

| File                           | Responsibility                                                                                    |
| ------------------------------ | ------------------------------------------------------------------------------------------------- |
| `sqlite-connection.service.ts` | Connection factory and lifecycle. Applies pragmas, runs migrations on open, checkpoints on close. |
| `transaction.service.ts`       | `withTransaction(fn)` wrapper so repositories never manage transaction state themselves.          |

## Pragmas to set on open, and why

| Pragma         | Value  | Reason                                                                                                                |
| -------------- | ------ | --------------------------------------------------------------------------------------------------------------------- |
| `journal_mode` | `WAL`  | Readers do not block the writer. A report query must never stall the cashier taking the next order.                   |
| `synchronous`  | `FULL` | A till loses power. `NORMAL` can lose the last transaction on an unclean shutdown; a lost paid order is unacceptable. |
| `foreign_keys` | `ON`   | Off by default in SQLite. Without it, referential integrity is decorative.                                            |
| `busy_timeout` | `5000` | Fail slowly rather than instantly on a momentary lock.                                                                |

## Why `better-sqlite3`

It is **synchronous**, which is the right choice here and unusual enough to
justify:

- Local SQLite reads are microseconds. Wrapping them in promises adds
  event-loop scheduling latency and nothing else.
- Synchronous calls make transactions genuinely atomic without an async
  transaction manager — no accidental `await` interleaving two writes.
- It runs in the main process, so it never blocks the UI thread.

## Native module note

`better-sqlite3` compiles against a specific Node ABI and must be rebuilt for
Electron's. `pnpm --filter @rms/pos-desktop rebuild:native` does this; it must
be run after installing the dependency and after any Electron version bump.
`asarUnpack: ['**/*.node']` in `electron-builder.yml` is already configured so
the compiled binary is loadable from a packaged build.
