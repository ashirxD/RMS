# @rms/backend

Cloud synchronisation and multi-tenant API.

**Status: scaffolded, not implemented (Sprint 4).**

## Non-negotiable constraint

The POS **never** calls this service on the order-taking or receipt-printing
path. SQLite on the till is the source of truth; this backend is a replica and a
fan-out point for the other clients.

Concretely, the following must remain true no matter what happens to this
service:

- An order can be created, amended, paid and printed with the network cable
  unplugged.
- Losing this service for a week loses no data — it only delays replication.

## Planned responsibilities

| Responsibility      | Notes                                                                                                           |
| ------------------- | --------------------------------------------------------------------------------------------------------------- |
| Sync ingest         | Accepts batches from each till's outbox. Idempotent by mutation id.                                             |
| Conflict resolution | Last-writer-wins per field, with an append-only audit trail. UUIDv7 keys mean no id reconciliation is required. |
| Multi-tenancy       | Every row is scoped by `tenantId`; enforced at the query layer, not in application code.                        |
| Fan-out             | Pushes order events to the Kitchen Display and waiter apps.                                                     |
| Reporting reads     | Aggregations the tills should not be asked to compute.                                                          |

## Why it is empty today

Designing a sync API before the local schema exists produces a protocol shaped
around guesses. Sprint 2 defines the SQLite schema and the repository ports;
this service is designed against those, not ahead of them.
