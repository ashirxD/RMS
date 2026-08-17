# 0006 — Zustand for renderer shared client state

**Status:** Accepted · Sprint 3A (Stage 3A.6.4)

## Context

Sprint 1 recorded the opposite position, in three places: `docs/architecture.md`
§11 ("A state management library — Sprint 2's cart is one reducer scoped to one
screen"), `apps/pos-desktop/src/store/README.md` ("Add it when there is state
that needs it, not in anticipation"), and the Stage 3A.6.1–3A.6.3 briefs, each
of which explicitly forbade introducing one. **This ADR reverses that.** The
earlier reasoning was sound for the renderer as it stood and is not disowned
here; what changed is the ordering argument, not the analysis.

At the time of writing, the renderer has four screens and genuinely no shared
client state — every candidate is either owned by SQLite, held in a React
Context from Shell Hardening, or correctly local to one component. On the "add
it when you need it" rule, the right answer today would still be "not yet."

The countervailing argument, and the one accepted: the renderer is about to grow
the POS, the remaining Admin screens, and later Cloud Sync, Inventory and
Accounting. Adopting a state library _during_ that growth means the first three
screens each invent their own convention and the fourth inherits the mess. The
cost of deciding early is one dependency carried unused for a while; the cost of
deciding late is a migration across a codebase several times the current size.
The library is therefore adopted before the state exists, so that the first
piece of real state has somewhere obvious to go.

## Options considered

**Keep React Context only.** Works, no dependency, already in use for three
concerns. Rejected for the POS ticket specifically: Context re-renders every
consumer on any change to the provided value, and a ticket updated on every
keypress of a quantity would re-render the entire order screen. Selector-based
subscription is the actual requirement, and Context does not have it.

**`useReducer` scoped to the order screen**, as Sprint 1 planned. Sufficient for
one screen, and genuinely the right call if the POS were the only consumer. It
stops working the moment a second component outside that tree needs to know a
ticket is open — the topbar's unsaved indicator, a print-queue badge — which is
a certainty rather than a hypothetical.

**Redux Toolkit.** The most capable option and the best devtools. Rejected on
weight and ceremony: this is one till running on Core-i5-class hardware with no
time-travel debugging requirement, and the store/reducer/action boilerplate is
real cost paid on every slice.

**TanStack Query / SWR.** Rejected because they solve a problem this application
does not have. They manage _server_ state — caching, revalidation, request
deduplication over a network. The only data source here is a synchronous SQLite
read behind an IPC call, and caching it is precisely the failure this
architecture avoids (see below).

**Zustand.** _Chosen._ Selector-based subscription, no provider, small, and
testable outside React.

## Decision

Zustand is the renderer's shared **client** state library, under one rule:

> If SQLite knows about it, it does not belong in a store.

Slices live in `apps/pos-desktop/src/state/`, one per bounded concern, never a
single global store. Server data continues to be read per-component through
`useRemoteResource` and the `*.client.ts` facades. The layering is unchanged:

```
React UI → Zustand (client state)  ┐
                                   ├→ *.client.ts → window.rms → IPC → Service → Repository → SQLite
React UI → useRemoteResource       ┘
```

Zustand sits _beside_ the data path, not in front of it. A slice never calls a
facade.

### Why the rule is the important half

A store that caches menu prices or settings is a second source of truth. It goes
stale the first time a write fails, and the failure mode is a screen showing a
total the database disagrees with — on a receipt, in front of a customer. This
is the same reasoning that keeps `useRemoteResource` cache-free and that made
every menu mutation return the whole `MenuDto`.

### Enforcement

Convention would not survive contact with four more screens, so the rule is
mechanical. `eslint.config.js` gains a `src/state/**` zone in which:

- `zustand` may be imported **only** here — a `create()` inside a component is a
  second store registry nothing else can see;
- `*.client.ts`, `@/services/**` and `@/ipc/**` are barred, so a slice
  structurally _cannot_ cache what is behind the IPC boundary;
- components, pages and layouts are barred, so state cannot depend on its UI.

Verified in both directions at adoption time, including that the pre-existing
renderer bans still fire inside the new zone.

## Existing Context providers are not migrated

`ServiceProvider` (dependency injection), `SessionProvider` and `ToastProvider`
(Shell Hardening) stay as React Context. Rewriting working infrastructure to use
a newly-adopted library is churn, not architecture, and the session in
particular will be reworked by the authentication milestone anyway.

The cost is honest and is the main one this ADR incurs: **the renderer now has
two client-state mechanisms.** That is mitigated by the import path making the
distinction visible, by `src/state/README.md` stating which is for what, and by
the rule that Context is not extended further — new shared client state is a
slice.

## Consequences

**Costs.**

- Two mechanisms, as above. A reader must learn both.
- A dependency shipped before it has a single consumer. At adoption there are
  zero slices, and there will be until the Order Engine lands.
- The `create<T>()(...)` curried form is required for inference under this
  repository's TypeScript settings, which is a papercut every author hits once.
- Zustand stores are module singletons. A component under test picks up state
  left by a previous test unless the store is reset, which the eventual test
  setup must handle.

**Benefits.**

- The POS ticket has an obvious home before it is written.
- Selector subscription keeps re-renders proportional to what actually changed,
  which matters on the target hardware.
- Slices are plain functions, testable without React.

## Supersedes

The "no state management library" position in `docs/architecture.md` §11 and
`apps/pos-desktop/src/store/README.md`, both updated to point here.
