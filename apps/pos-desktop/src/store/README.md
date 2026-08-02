# `src/store`

Renderer-side state and dependency injection.

## What is here now

[`ServiceProvider.tsx`](ServiceProvider.tsx) — the React context that injects
the application services built by `src/services/container.ts`. Components read
it through the `useServices()` hook and therefore depend on interfaces, never on
a concrete client.

## What belongs here later, and what does not

| Kind of state                                     | Lives where                                                        |
| ------------------------------------------------- | ------------------------------------------------------------------ |
| The order currently being built on screen         | Here — it is genuinely client state                                |
| Selected menu category, open modal, keypad buffer | Component-local `useState`                                         |
| Persisted orders, menu, settings                  | **Not here.** SQLite in the main process, reached through a client |

The distinction matters. Mirroring persisted data into a renderer store creates
a second source of truth that will disagree with SQLite the first time a write
fails, and disagreement about whether an order was paid is the worst class of
bug this product can have.

## On adding a state library

Nothing beyond React context is installed, deliberately. Sprint 2's cart state
is a single reducer scoped to the order screen — `useReducer` handles it without
a dependency. If cross-screen client state genuinely appears (offline banner,
active shift, print queue indicator), Zustand is the intended choice: small,
unopinionated, no provider tree, and testable outside React.

Add it when there is state that needs it, not in anticipation.
