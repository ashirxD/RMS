# 0005 — UUIDv7 identifiers and integer minor units for money

**Status:** Accepted · Sprint 1 (applied from Sprint 2)

## Context

Two data representation choices are effectively irreversible once customer data
exists, so they are made now, before the first table is created.

Both follow from the offline-first constraint in
[ADR 0002](0002-sqlite-as-the-offline-source-of-truth.md): several tills create
records concurrently, with no coordination and no connectivity, and those
records must later merge into one cloud database without reconciliation.

## Decision 1 — UUIDv7 primary keys

### Options considered

**Auto-increment integers.** Impossible. Six offline tills would each allocate
`id = 41`, and merging is then a rewrite of every foreign key.

**UUIDv4.** Solves uniqueness, but the values are random. Random primary keys
scatter inserts across a B-tree, causing page splits and index fragmentation on
the hot write path, and they give sync no natural ordering.

**UUIDv7.** _Chosen._ Embeds a 48-bit millisecond timestamp in its high bits, so
values are globally unique _and_ time-ordered.

### Why v7 specifically

1. Generated offline with no coordination, like v4.
2. Time-ordered, so SQLite appends to the right-hand edge of the index instead
   of fragmenting it.
3. The outbox gets a natural replay order for free — no separate sequence
   column, no clock-skew tie-breaking during merge.
4. Still opaque enough to expose in a URL or on a receipt without leaking a
   record count, which auto-increment integers do.

Exposed as `createId()` from `@rms/shared-utils`, so the choice is behind one
function if it ever needs revisiting.

## Decision 2 — Money as integer minor units

### Options considered

**JavaScript `number` (float).** Rejected. IEEE-754 cannot represent 0.10
exactly. Accumulated across a 33-line ticket with per-line tax and a
percentage discount, the total drifts from the sum of the printed lines — a
receipt that does not add up is a compliance problem, not a rounding nit.

**A decimal library (`decimal.js`, `big.js`).** Correct, but adds a dependency,
a serialisation format, and a class that must survive the IPC structured clone.

**Integer minor units.** _Chosen._ £12.34 is stored and computed as `1234`.

### Consequences of the integer choice

- Every arithmetic operation is exact, and SQLite stores it as `INTEGER`.
- It serialises across IPC and JSON with no custom handling.
- **Rounding becomes explicit.** Percentage discounts and tax produce fractions,
  and the code must state where the rounding happens and in which direction.
  That is a feature: tax rounding rules are jurisdiction-specific and must be
  visible in the code rather than emergent from float behaviour.
- **Currencies with other exponents need care.** Not every currency has two
  decimal places, so the minor-unit exponent belongs in the settings service
  alongside the currency code, not hard-coded as `100`.
- Formatting for display is a presentation concern, applied at render.

## Consequences

**Positive**

- Both classes of bug — id collision on merge, and money that does not balance —
  are eliminated structurally rather than tested for.
- No reconciliation step is needed when tills sync.

**Negative**

- Developers must remember that `total` is `1234`, not `12.34`. Sprint 2 makes
  this a branded type so a raw `number` cannot be passed where money is
  expected.
- UUIDs are 36 characters as text, so indexes are larger than integer keys.
  Irrelevant at single-restaurant volumes; revisit with a 16-byte `BLOB` if it
  ever matters.
