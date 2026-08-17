# `src/state`

Zustand slices. Shared **client** state for the renderer, and nothing else.

## The one rule

> If SQLite knows about it, it does not belong here.

A slice holds state that exists only because a screen is open: the ticket being
built, which pane is showing, what the operator has selected but not yet saved.
The moment a value is persisted, SQLite owns it, and the renderer reads it
through a `*.client.ts` facade — never through a copy kept here.

This is not stylistic. A store that caches menu prices is a second source of
truth that goes stale the first time a write fails, and "the screen said £12.50
but the receipt says £13.00" is the single worst class of bug this product can
ship. `useRemoteResource` deliberately has no cache for the same reason.

## What goes where

| State                                                       | Home                                 | Why                                                        |
| ----------------------------------------------------------- | ------------------------------------ | ---------------------------------------------------------- |
| The order being built, before it is saved                   | **Here**                             | Genuinely client state, read by several components at once |
| Cross-screen UI mode, print-queue indicator, offline banner | **Here**                             | Outlives a single screen                                   |
| Menu, settings, printers, users, database status            | `useRemoteResource` in the component | SQLite owns it                                             |
| Form drafts, modal open/closed, a pending confirmation      | Component `useState`                 | One screen's business; a store adds nothing                |
| The signed-in operator                                      | `src/store/session-context.ts`       | React Context, from Shell Hardening                        |
| Toast queue                                                 | `src/store/toast-context.ts`         | React Context, from Shell Hardening                        |
| The service facades themselves                              | `src/store/service-context.ts`       | Dependency injection, not state                            |

### Why Context and Zustand both exist

`src/store/` holds React Context: dependency injection, plus the two shell
concerns that predate this folder. `src/state/` holds Zustand. The split is
visible in the import path, which is what makes it reviewable.

The Context providers were not migrated. They work, they are small, and
rewriting working infrastructure to use a newly-adopted library is churn, not
architecture. The rule going forward is simply: **new shared client state is a
slice here.** Context is not extended further.

## Enforcement

`eslint.config.js` makes both directions mechanical rather than aspirational:

- **`zustand` may only be imported from this folder.** A `create()` call inside
  a component or a hook is a second store registry nothing else can see, which
  is how "shared" state quietly becomes two disagreeing copies.
- **A slice may not import `*.client.ts`, `@/services/**` or `@/ipc/**`.** This
  is the "one rule" above, enforced. A slice that cannot reach the IPC boundary
  cannot cache what is behind it.
- **A slice may not import components, pages or layouts.** State must not
  depend on the UI that renders it.
- Everything the renderer is already barred from — Electron, Node, SQLite,
  repositories, main-process services — stays barred here.

## Writing a slice

One slice per bounded concern, named `<concern>.slice.ts`. Never one global
store: a single store means every consumer re-renders on every unrelated change,
which matters on the Core-i5 hardware this runs on.

```ts
import { create } from 'zustand';

interface PaneState {
  readonly activePane: 'grid' | 'ticket';
  setActivePane: (pane: 'grid' | 'ticket') => void;
}

export const usePaneStore = create<PaneState>()((set) => ({
  activePane: 'grid',
  setActivePane: (activePane) => {
    set({ activePane });
  },
}));
```

Note `create<T>()(...)` — the curried form. It is required for the generic to
infer correctly under this repository's TypeScript settings.

### Selector discipline

Always subscribe to the narrowest value you need:

```ts
const activePane = usePaneStore((state) => state.activePane); // re-renders on change to activePane
const store = usePaneStore(); // re-renders on ANY change — do not
```

Selecting the whole store is the default mistake with Zustand and it silently
turns every slice into a global re-render trigger. For a derived object, use
`useShallow` from `zustand/react/shallow` rather than returning a fresh literal,
which would compare unequal on every render.

Actions are defined inside the slice and are stable, so they can be selected
once and left out of dependency arrays.

## Current contents

**None.** The library and the boundary are in place; no slice has been written,
because no state in the renderer today qualifies. Every candidate is either
owned by SQLite, already owned by a Context provider, or correctly local to one
component.

The first real slice is the POS ticket, and it arrives with the Order Engine.
That is deliberate — a folder with conventions and no contents is honest, and
inventing a slice to justify the dependency would be exactly the "second
database" this file exists to prevent.
