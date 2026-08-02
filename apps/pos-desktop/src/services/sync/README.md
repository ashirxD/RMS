# `services/sync`

**Sprint 4. Reserved.**

Replicates local data to `@rms/backend` whenever connectivity allows.

## The rule this module exists to protect

> The POS never waits for sync. Ever.

Sync is a background process reading an outbox. If it is stopped, failing, or
has never once succeeded, order taking and receipt printing are unaffected.

## Planned contents

| File                      | Responsibility                                                                                                                                  |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `sync.service.ts`         | Drains the outbox, applies backoff, records watermarks.                                                                                         |
| `outbox.repository.ts`    | Append-only local mutation log.                                                                                                                 |
| `connectivity.service.ts` | Reachability detection. Deliberately not `navigator.onLine`, which reports the link state of the adapter, not whether the backend is reachable. |
| `conflict-resolver.ts`    | Deterministic merge for rows edited on two devices.                                                                                             |

## Design constraints

- **Outbox, not diffing.** Every mutation is appended locally as it happens.
  Comparing two databases after a week offline is both slow and lossy.
- **Idempotent by mutation id.** The network will deliver the same batch twice;
  the server must accept that without duplicating an order.
- **Exponential backoff with jitter.** Fifty tills in a chain reconnecting after
  a regional outage must not synchronise their retries into a thundering herd.
- **Sync failures are invisible to the cashier.** They are logged and surfaced
  to the manager's screen, never as a modal during service.
