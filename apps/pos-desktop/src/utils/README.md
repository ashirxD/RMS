# `src/utils`

Helpers that are specific to **this application** and used by more than one
module within it.

## The rule that keeps this folder from becoming a junk drawer

Before adding a file here, answer one question:

> Would the Kitchen Display, the waiter app or the backend also want this?

- **Yes** → it belongs in `@rms/shared-utils`, not here. Money formatting, id
  generation, date handling and the `Result` helpers all live there for exactly
  this reason.
- **No** → it belongs here, but only if it is used in at least two places.
  A helper with one caller belongs next to that caller.

## Constraints

- **Pure functions only.** No I/O, no `window`, no module-level mutable state.
- **No domain knowledge.** A function that knows what a discount is belongs in
  `services/order/order.rules.ts`, where it can be found and tested as a
  business rule.

Empty in Sprint 1 — there is nothing yet that meets the bar.
