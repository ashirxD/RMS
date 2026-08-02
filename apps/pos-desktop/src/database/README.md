# `src/database`

**Sprint 2. Reserved.**

The SQLite adapter. The only part of the application that knows SQL exists.

## Planned structure

```
database/
  migrations/          Ordered, forward-only .sql files (0001_initial.sql, ...)
  repositories/        Concrete implementations of the ports in src/repositories
  mappers/             Row  <->  domain object translation
  schema.ts            Table and column name constants — no magic strings in SQL
  migrator.ts          Applies pending migrations inside a transaction on open
```

## Migration policy

- **Forward-only.** There are no `down` migrations. A restaurant that has taken
  orders on a new schema cannot be rolled back without losing them; the recovery
  path is a fix-forward migration plus a restore from backup.
- **Applied automatically on startup**, inside a single transaction. A till that
  fails to migrate must refuse to start rather than run on a half-applied
  schema.
- **Numbered and immutable.** Once a migration has shipped to a customer, its
  contents are frozen forever. Corrections are new migrations.
- **The applied version is recorded in the database**, so an update that skips
  three releases still applies every intermediate migration in order.

## Schema principles

| Principle                            | Reason                                                                                                                         |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------ |
| UUIDv7 primary keys                  | Generated offline on many tills without collision, and time-ordered so inserts append to the B-tree instead of fragmenting it. |
| Integer minor units for money        | Floating point cannot represent 0.10 exactly; a 33-line ticket will not balance.                                               |
| UTC ISO-8601 timestamps as `TEXT`    | Unambiguous across time zones and daylight-saving transitions, and lexicographically sortable in SQLite.                       |
| `updatedAt` on every synced table    | The precondition for last-writer-wins conflict resolution in Sprint 4.                                                         |
| Soft deletes on transactional tables | A voided order is an auditable event, not an absence of one.                                                                   |

## Backups

A till's SQLite file is the source of truth until it has synced. Sprint 2 adds a
scheduled `VACUUM INTO` snapshot to a second physical location on the machine —
before the cloud exists, that snapshot is the only thing standing between a
failed disk and a lost trading day.
