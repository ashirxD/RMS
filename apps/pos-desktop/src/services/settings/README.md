# `services/settings`

**Sprint 2. Reserved.**

Persistent, operator- and owner-configurable settings: tenant identity, tax
rules, currency and locale, printer selection, receipt branding, till number.

## Planned contents

| File                  | Responsibility                                                               |
| --------------------- | ---------------------------------------------------------------------------- |
| `settings.service.ts` | Typed read/write over the settings repository, with Zod validation on write. |
| `settings.schema.ts`  | The single Zod schema defining every setting and its default.                |
| `settings.client.ts`  | Renderer facade for the settings screens.                                    |

## Design constraints

- **Distinct from environment configuration.** `src/electron/main/config` holds
  values fixed at build or launch time (log level, DevTools). This folder holds
  values a restaurant changes during normal operation and which must survive an
  application update.
- **Always has a valid local snapshot.** Settings pushed from the admin panel
  arrive asynchronously. If the last sync was a week ago, the till operates on
  the last known-good values — it never blocks and never falls back to
  hard-coded defaults mid-service.
- **Schema-validated on write and on load.** A corrupted or partially-migrated
  settings row must fail loudly at startup, not produce a 0% tax rate.
- **Changing a setting emits an event.** The printer service re-resolves its
  device; the receipt service invalidates its cached template.
