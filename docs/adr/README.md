# Architecture Decision Records

Each ADR captures one decision: the constraint that forced it, the options that
were genuinely considered, what was chosen, and what it costs.

The value is in the rejected options. A year from now, someone will propose the
alternative — these records answer "did we think about that?" without relying on
anyone's memory.

## Rules

- One decision per record. Numbered sequentially, never renumbered.
- **Immutable once accepted.** A decision that changes gets a _new_ ADR that
  supersedes the old one; the original stays, marked superseded.
- Record the cost honestly. An ADR with no downside section was not a decision.

## Index

| #                                                                       | Decision                                                | Status   |
| ----------------------------------------------------------------------- | ------------------------------------------------------- | -------- |
| [0001](0001-clean-architecture-across-the-electron-process-boundary.md) | Clean Architecture across the Electron process boundary | Accepted |
| [0002](0002-sqlite-as-the-offline-source-of-truth.md)                   | SQLite is the offline source of truth                   | Accepted |
| [0003](0003-typed-ipc-contract-and-narrow-preload-bridge.md)            | A typed IPC contract with a narrow preload bridge       | Accepted |
| [0004](0004-pnpm-monorepo-with-internal-source-packages.md)             | pnpm monorepo with internal source packages             | Accepted |
| [0005](0005-uuidv7-and-integer-money.md)                                | UUIDv7 identifiers and integer minor units for money    | Accepted |
| [0006](0006-zustand-for-renderer-shared-state.md)                       | Zustand for renderer shared client state                | Accepted |
