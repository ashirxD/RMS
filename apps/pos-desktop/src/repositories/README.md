# `src/repositories`

**Sprint 2. Reserved.**

Repository **ports** — interfaces describing how the application persists and
retrieves data, expressed entirely in domain terms.

## The single most important boundary in this codebase

A service depends on `IOrderRepository`. It never depends on `better-sqlite3`,
never sees a SQL string, and never knows a row exists.

```
OrderService ──depends on──▶ IOrderRepository   (this folder: an interface)
                                   ▲
                                   │ implements
                        SqliteOrderRepository   (src/database: the adapter)
```

This inversion is what makes the roadmap achievable:

| Future requirement                 | Cost, because of this boundary                                                              |
| ---------------------------------- | ------------------------------------------------------------------------------------------- |
| Cloud sync (Sprint 4)              | A decorator that appends to the outbox after each write. `OrderService` unchanged.          |
| Unit-testing order rules           | An in-memory `Map` implementing the interface. No database, no fixtures, millisecond tests. |
| Swapping SQLite for another engine | One new adapter folder. Zero service changes.                                               |
| Read replicas for reporting        | A second implementation behind the same interface.                                          |

## Rules

1. **Interfaces only in this folder.** Implementations live in `src/database`.
2. **Domain vocabulary only.** `findUnpaidOrdersForShift(shiftId)`, not
   `query(sql, params)`. A method that leaks SQL has leaked the adapter.
3. **No transaction control.** Repositories participate in a transaction the
   service opened; they do not open their own.
4. **Return domain objects, not rows.** Mapping is the adapter's job.

## Planned ports

| Port                      | Sprint |
| ------------------------- | ------ |
| `order.repository.ts`     | 2      |
| `menu.repository.ts`      | 2      |
| `settings.repository.ts`  | 2      |
| `print-job.repository.ts` | 3      |
| `outbox.repository.ts`    | 4      |
