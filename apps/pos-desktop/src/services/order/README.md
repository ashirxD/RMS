# `services/order`

**Sprint 2. Reserved.**

The core use cases of the POS: open a ticket, add and void lines, apply
discounts and tax, take payment, close the order.

## Planned contents

| File               | Responsibility                                                                                            |
| ------------------ | --------------------------------------------------------------------------------------------------------- |
| `order.service.ts` | Use cases. Depends on `IOrderRepository`, `Clock` and `Logger` — never on SQLite.                         |
| `order.rules.ts`   | Pure domain rules: totals, tax, discount eligibility, void permissions. No I/O, exhaustively unit tested. |
| `order.client.ts`  | Renderer facade the UI depends on.                                                                        |
| `order.mapper.ts`  | Translation between persistence rows and domain objects.                                                  |

## Design constraints

- **Money is never a float.** Totals are integer minor units (cents/paisa).
  IEEE-754 rounding on a 33-line ticket produces receipts that do not balance.
- **`createOrder` must never await the network.** Publishing to the KDS or the
  cloud is an outbox append, and the outbox is drained by a background worker.
- **Every mutation is idempotent by id.** A retry after a crash during service
  must not duplicate an order.
- **Totals are recomputed and persisted, never trusted from the renderer.** The
  UI computes them for display; the service computes them for the record.
