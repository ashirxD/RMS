# Sprint 3A.5 — IPC Boundary: Audit

Written **before** any code change, per the stage brief. Records what the IPC
layer is today, what it gets wrong, and exactly which channels the completed
Sprint 3A.4 services still need.

---

## 1. Where things live

| Concern                           | Location                                                                          |
| --------------------------------- | --------------------------------------------------------------------------------- |
| Channel → request/response map    | `packages/shared-types/src/ipc/contract.ts` (`IpcContract`)                       |
| Channel name constants            | `packages/shared-types/src/ipc/channels.ts` (`IPC_CHANNELS`, `satisfies` guarded) |
| Renderer-facing bridge interfaces | `packages/shared-types/src/ipc/bridge.ts` (`RmsBridge`)                           |
| Result envelope                   | `packages/shared-types/src/ipc/envelope.ts` (`IpcResult`)                         |
| Handler registration              | `apps/pos-desktop/src/ipc/main/register-handlers.ts` → `handlers/*.handlers.ts`   |
| Cross-cutting router              | `apps/pos-desktop/src/ipc/main/ipc-router.ts` (`createIpcRouter`)                 |
| Preload bridge implementation     | `apps/pos-desktop/src/electron/preload/bridge.ts`                                 |
| Preload entry                     | `apps/pos-desktop/src/electron/preload/index.ts`                                  |
| Service wiring                    | `apps/pos-desktop/src/electron/main/composition-root.ts`                          |

The architecture is already correct and needs **no redesign**. Adding a channel
is the five-step recipe in `docs/development.md`: contract → constant → bridge
interface + preload method → handler → renderer client.

## 2. Existing channels (15)

| Channel                      | Request                         | Response              | Backing service                             |
| ---------------------------- | ------------------------------- | --------------------- | ------------------------------------------- |
| `system:get-app-info`        | `undefined`                     | `AppInfo`             | `SystemService`                             |
| `settings:get-snapshot`      | `undefined`                     | `SettingsSnapshotDto` | `SettingsService`                           |
| `settings:update-restaurant` | `UpdateRestaurantSettingsInput` | `SettingsSnapshotDto` | `SettingsService`                           |
| `menu:get-menu`              | `undefined`                     | `MenuDto`             | `MenuService`                               |
| `menu:create-category`       | `CreateCategoryInput`           | `MenuDto`             | `MenuService`                               |
| `menu:update-category`       | `UpdateCategoryInput`           | `MenuDto`             | `MenuService`                               |
| `menu:delete-category`       | `{ id }`                        | `MenuDto`             | `MenuService`                               |
| `menu:create-item`           | `CreateMenuItemInput`           | `MenuDto`             | `MenuService`                               |
| `menu:update-item`           | `UpdateMenuItemInput`           | `MenuDto`             | `MenuService`                               |
| `menu:delete-item`           | `{ id }`                        | `MenuDto`             | `MenuService`                               |
| `menu:set-item-availability` | `SetItemAvailabilityInput`      | `MenuDto`             | `MenuService`                               |
| `database:get-status`        | `undefined`                     | `DatabaseStatusDto`   | `HealthCheckService`                        |
| `database:run-deep-check`    | `undefined`                     | `DatabaseStatusDto`   | `HealthCheckService`                        |
| `database:create-backup`     | `undefined`                     | `BackupDto`           | `BackupService` **+ repository (see §4.1)** |
| `database:list-backups`      | `undefined`                     | `BackupListDto`       | `BackupService`                             |

All 15 were observed handling traffic during the verified Electron boot.

## 3. What the existing layer gets right

- **No generic invoke pipe.** `invoke()` in `bridge.ts` is module-private. The
  renderer receives named methods only, so a compromised dependency cannot
  reach a channel the UI does not use.
- **Frozen bridge**, at every level, as defence in depth.
- **Sender verification** on every call (`isTrustedRendererUrl`), a second line
  of defence behind the navigation guards.
- **Mandatory Zod validation** — `register()` cannot be called without a schema;
  the payload is parsed before any handler runs.
- **Error flattening** via `toSerializedError`, which reduces any non-`AppError`
  throwable to a fixed generic message. Stack traces, paths and SQL never cross.
- **Responses are plain DTOs.** Domain classes use `#private` fields, making a
  domain object structurally incompatible with its DTO — a missing `.toDto()`
  is a compile error, not a silent prototype-strip in the structured clone.
- **Startup-only services are deliberately absent**: connection, migration,
  seed, bootstrap and restore have no channel at all.

## 4. Findings

### 4.1 Violation — `database:create-backup` calls a repository directly

`database.handlers.ts` writes `SYSTEM_SETTING_KEYS.LAST_BACKUP_AT` straight
through `SystemSettingRepository`, so the handler performs orchestration
(create backup **and** record its timestamp) rather than delegating it:

```ts
const backup = dependencies.backups.create(BACKUP_REASONS.MANUAL);
const now = nowIso();
dependencies.systemSettings.setString(SYSTEM_SETTING_KEYS.LAST_BACKUP_AT, now, now);
```

**Severity: low — layering smell, not a security or correctness defect.** The
repository is main-process-only; nothing about it reaches the renderer, and the
same two-step pairing already exists correctly inside
`DatabaseBootstrapService`.

**Not corrected in this stage, deliberately.** Every available fix — adding a
`systemSettings` dependency to `BackupService`, or adding a new orchestration
method — is a _service-layer change_, which this stage explicitly forbids
("without redesigning the service layer", "do not redesign Application
Services"). Recommended as a small Stage 3A.6 cleanup: give `BackupService.create()`
the timestamp write, which would also remove the duplicate in bootstrap.

### 4.2 Gap — no authentication or authorization at the boundary

There is **no session, no signed-in user, and no permission check** anywhere in
the router or any handler. `LoginPage` remains the Sprint 1 placeholder, and
`domain/user/permissions.ts` says outright that "enforcement arrives with
authentication".

This matters for this stage because it means **exposing `UserService` over IPC
gives any renderer code the ability to create, edit and deactivate staff without
authenticating.** That is acceptable _for now_ on the same basis the rest of the
app operates — the renderer is our own sandboxed code, sender-verified, with no
remote content and a strict CSP — but it is a real gap that must close before
this ships to a restaurant.

**Out of scope here** (authentication is not an IPC-boundary concern), but
recorded prominently. The router is the correct future insertion point: a
permission check added to `createIpcRouter` applies to every channel at once,
which is exactly why cross-cutting concerns live there.

### 4.3 No other violations

- No handler bypasses its service other than §4.1.
- Preload exposes no `require`, `electron`, `ipcRenderer`, `fs` or `path`.
- No renderer-reachable API exposes an Electron or filesystem primitive.
- No channel returns a class instance, handle, buffer or function.

## 5. Services with no IPC access

Every Sprint 3A.4 service below is fully implemented and verified, but
unreachable from the renderer:

| Service                                          | Status                                         |
| ------------------------------------------------ | ---------------------------------------------- |
| `PrinterService`                                 | no channels                                    |
| `UserService`                                    | no channels                                    |
| `RoleService`                                    | no channels                                    |
| `SystemSettingsService`                          | no channels                                    |
| `MediaService`                                   | no channels                                    |
| `SettingsService` — tax / service-charge methods | no channels (only restaurant settings exposed) |

## 6. Channels this stage will add

Taken from the **approved design doc §7**, which is the authoritative list.

| Domain            | Channels                                                                                     | Service method            |
| ----------------- | -------------------------------------------------------------------------------------------- | ------------------------- |
| `settings`        | `create-tax-setting`, `update-tax-setting`, `create-service-charge`, `update-service-charge` | `SettingsService.*`       |
| `printer`         | `list`, `create`, `update`, `set-default`                                                    | `PrinterService.*`        |
| `user`            | `list`, `create`, `update`, `deactivate`, `activate`, `reset-pin`                            | `UserService.*`           |
| `role`            | `list`                                                                                       | `RoleService.list`        |
| `system-settings` | `get-all`, `update`                                                                          | `SystemSettingsService.*` |
| `media`           | `save-image`, `read-image`                                                                   | `MediaService.*`          |

Three deliberate deviations from the design doc's list, each justified:

1. **`user:activate` added** (doc lists only `deactivate`). The approved C1 fix
   exists specifically so a deactivated account stays visible _and can be
   reactivated_; shipping `deactivate` without `activate` would re-break C1 at
   the IPC layer. Reactivation is technically reachable through `user:update`,
   but only by resending the entire record to flip one boolean — clunky and
   race-prone.
2. **`media:save-image` + `media:read-image` instead of `media:pick-image`.**
   The doc imagined a channel opening Electron's native `dialog.showOpenDialog`.
   That is unnecessary: a sandboxed renderer can produce a data URI from a
   standard `<input type="file">` + `FileReader` with **zero** new privileged
   surface. Adding a native-dialog channel would widen the Electron surface for
   no benefit, so the picker is not implemented. `read-image` is required
   because DTOs carry `imagePath`, not image bytes.
3. **`user:soft-delete` NOT exposed.** Design doc §8 specifies "deactivate
   action (no delete)" for the User Management screen. The service method stays
   main-process-only.

## 7. Deliberately not exposed

- `UserService.get`, `softDelete`; `PrinterService.get`, `activate`,
  `deactivate`, `clearDefault`, `validateConfiguration` — not in the approved
  UI plan. Activation/default-clearing are reachable through `printer:update`
  and `printer:set-default`.
- `MenuService.getCategory`, `getItem`, `setCategoryActive`, `setItemActive`,
  `changeCategoryOrder`, `changeItemOrder` — added in 3A.4 beyond the design
  doc; the existing eight menu channels cover the approved UI plan.
- `SettingsService.requireSettings`, `currency` — internal composition helpers.
- Connection, migration, seed, bootstrap, restore — startup-only, by design.

## 8. Naming convention (unchanged, reaffirmed)

`<domain>:<verb-noun>`, kebab-cased, domain mapping 1:1 onto a `src/services/`
folder. Constants in `IPC_CHANNELS`; never a literal at a call site. New
domains introduced here: `printer`, `user`, `role`, `system-settings`, `media`.

## 9. Layer responsibilities (reaffirmed, not redesigned)

| Layer               | Owns                                                                |
| ------------------- | ------------------------------------------------------------------- |
| IPC                 | shape, serialization, boundary validation, sender trust             |
| Application Service | use-case rules, orchestration, transactions, (future) authorization |
| Domain              | business invariants                                                 |
| Repository          | persistence                                                         |

Boundary validation must **not** restate domain rules. Schemas below check
types, ranges that are structural (a UUID is a UUID), and string lengths; they
do not re-implement "a service charge is percentage-or-fixed, never both" —
that stays in the domain, where it is already tested.

---

## 10. Outcome — one defect found by the runtime test

Implementation proceeded as planned above. The end-to-end IPC test (75 checks
driven through `window.rms` in the real Electron renderer) found a defect no
amount of type-checking could have caught:

**The Sprint 2 menu schemas never declared the Sprint 3A fields.** `z.object()`
strips unknown keys by default, and every new field is optional — so
`imagePath`, `icon`, `isVisible`, `barcode`, `costPriceMinor`, `isFeatured`,
`size` and `kitchenPrinterId` were **silently deleted at the boundary** on
their way to `MenuService`. Nothing failed: the service saw "absent", which its
partial-update semantics correctly read as "preserve what is stored", so every
Sprint 3A menu field was unreachable from the renderer while the channel
reported success.

TypeScript could not catch it — the stripped payload is still assignable to
`CreateMenuItemInput`, because the dropped fields are all optional.

Fixed in `menu.handlers.ts` by declaring all eight, with a comment recording
the failure mode. **Lesson for future stages: adding a field to a
`Create*`/`Update*` input is not complete until its IPC schema declares it, and
only an end-to-end test proves it.**

The two other reported failures on the first run were faults in the test's own
assertions, not the code, and were corrected: the router's fixed validation
message legitimately contains the word "expected".
