# `src/store`

Renderer-side **React Context**: dependency injection, and the two shell
concerns that predate `src/state/`.

> Shared client state now lives in [`src/state/`](../state/README.md) as Zustand
> slices — see [ADR 0006](../../../../docs/adr/0006-zustand-for-renderer-shared-state.md).
> This folder is not extended further. New shared client state is a slice.

## What is here now

[`ServiceProvider.tsx`](ServiceProvider.tsx) — the React context that injects
the application services built by `src/services/container.ts`. Components read
it through the `useServices()` hook and therefore depend on interfaces, never on
a concrete client. This one stays Context permanently: it is dependency
injection, not state, and a Zustand store of frozen facades would buy nothing
while losing the ability to render a component against a stub.

[`SessionProvider.tsx`](SessionProvider.tsx) and
[`ToastProvider.tsx`](ToastProvider.tsx) — the operator session and the toast
queue, from Shell Hardening. Both predate the Zustand decision and were
deliberately not migrated: rewriting working infrastructure to use a
newly-adopted library is churn, and the session will be reworked by the
authentication milestone regardless.

## What belongs here later, and what does not

| Kind of state                                     | Lives where                                                        |
| ------------------------------------------------- | ------------------------------------------------------------------ |
| The order currently being built on screen         | `src/state/` — a Zustand slice                                     |
| Selected menu category, open modal, keypad buffer | Component-local `useState`                                         |
| Persisted orders, menu, settings                  | **Not here.** SQLite in the main process, reached through a client |

The distinction matters. Mirroring persisted data into a renderer store creates
a second source of truth that will disagree with SQLite the first time a write
fails, and disagreement about whether an order was paid is the worst class of
bug this product can have. That rule is unchanged by the arrival of Zustand and
is now enforced by ESLint — see [`src/state/README.md`](../state/README.md).

## On adding a state library

Sprint 1 recorded "add it when there is state that needs it, not in
anticipation." Stage 3A.6.4 reversed that and adopted Zustand ahead of the need,
on the argument that introducing a state library _during_ the POS and Admin
build means each screen invents its own convention first.

The reasoning, the rejected alternatives, and the honest cost — two client-state
mechanisms in one renderer — are recorded in
[ADR 0006](../../../../docs/adr/0006-zustand-for-renderer-shared-state.md).
