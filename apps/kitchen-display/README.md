# Kitchen Display System (KDS)

**Status: reserved. Not a workspace package yet.**

This directory is intentionally not a pnpm workspace package — adding an empty
`package.json` would slow every `pnpm install` for no benefit. It becomes one
when work starts.

## Planned shape

A screen in the kitchen showing live tickets, with bump-bar / touch
acknowledgement and per-station routing (grill, fry, cold, pass).

## How it plugs into the existing architecture

The KDS runs on a _different machine_, so it cannot read the till's SQLite file.
It does not need to:

1. It consumes `@rms/shared-types` — the same `Order` and `OrderLine` contracts
   the POS uses, so a schema change breaks its build immediately.
2. The POS main process gains an `OrderEventPublisher` port, injected into
   `OrderService` at the composition root. `OrderService` itself does not
   change — this is the Open/Closed Principle doing its job.
3. Transport is LAN-first (the POS acts as a local server) with cloud fallback,
   so the kitchen keeps receiving tickets when the internet is down.

## Constraint inherited from the POS

If the KDS is unreachable, order taking must continue unaffected. Publishing is
fire-and-forget into the outbox — never on the critical path of `createOrder`.
