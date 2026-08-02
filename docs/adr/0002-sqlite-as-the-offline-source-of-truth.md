# 0002 — SQLite is the offline source of truth

**Status:** Accepted · Sprint 1 (implemented Sprint 2)

## Context

A restaurant must take orders and print receipts with the internet down, the LAN
down, and the backend permanently unreachable. A till that stops working during
service costs the customer real money.

This is a constraint on _where authority lives_, not merely a caching strategy.

## Options considered

**A. Backend authoritative, till caches for reads.**
The conventional SaaS shape. Rejected outright: writes would fail offline, which
is the exact scenario that must work.

**B. Backend authoritative with an offline write queue.**
Rejected. The till cannot allocate a ticket number, validate against current
stock, or confirm a payment without a round trip — so it must guess and later
reconcile. Reconciliation failures surface hours later as duplicated or missing
orders, and there is no good way to explain that to a restaurant.

**C. SQLite on the till is authoritative; the cloud is a replica.** _Chosen._

## Decision

The local SQLite database is the source of truth for everything the till
produces. The backend is a replica that catches up when connectivity allows, and
is never consulted to answer "what is on this ticket?".

Concretely:

- **Nothing on the order or print path awaits a network call** — not for
  pricing, ticket numbering, kitchen publishing or receipt generation. Anything
  that must leave the machine is appended to a local outbox and drained by a
  background worker.
- **Identifiers are generated locally** without coordination (see
  [ADR 0005](0005-uuidv7-and-integer-money.md)).
- **The settings service always holds a valid local snapshot.** Configuration
  pushed from the admin panel arrives asynchronously; if the last sync was a
  week ago, the till operates on the last known-good values.
- **`journal_mode=WAL`** so a reporting query never blocks the cashier, and
  **`synchronous=FULL`** because tills lose power and a lost paid order is
  unacceptable.
- **Sync failures are invisible to the cashier** — logged, surfaced to a
  manager, never a modal during service.

## Consequences

**Positive**

- The core product requirement is structurally satisfied rather than tested for.
- Order taking has no network latency at all.
- The backend can be down for a week with no data loss.

**Negative**

- **Conflict resolution becomes our problem.** Two devices editing the same row
  need a deterministic merge; we chose last-writer-wins per field with an
  append-only audit trail.
- **Backups become our problem.** Until a till has synced, its SQLite file is
  the only copy of a trading day. Sprint 2 adds a scheduled `VACUUM INTO`
  snapshot to a second location on the machine.
- **Schema migrations run on customer machines**, unattended, with no DBA. They
  are therefore forward-only, transactional, and must refuse to start the app on
  failure rather than run half-applied.
- Reporting across sites requires the cloud, so those numbers lag.

**Neutral**

- `better-sqlite3` is synchronous, which is correct here — local reads are
  microseconds, and synchronous calls make transactions genuinely atomic without
  an async transaction manager. It runs in the main process, so it never blocks
  the UI thread.
