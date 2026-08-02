# `src/services`

Application services — the use-case layer of Clean Architecture.

## The two file kinds in this folder

Because Electron splits one application across two processes, each domain has a
service on both sides of the bridge:

| Suffix         | Process  | Role                                                                                    |
| -------------- | -------- | --------------------------------------------------------------------------------------- |
| `*.service.ts` | Main     | The real use case. Orchestrates repositories and adapters. Contains the business rules. |
| `*.client.ts`  | Renderer | A thin facade the UI depends on. Calls the bridge and unwraps the `Result`. No rules.   |

`system/` is the reference implementation of the pair. Read
[`system/system.service.ts`](system/system.service.ts) and
[`system/system.client.ts`](system/system.client.ts) before adding a new domain.

## Rules

1. **A service never imports Electron, React or SQLite.** It depends on ports
   (`Logger`, `Clock`, `IOrderRepository`) that are injected into its factory.
   That is what makes it unit-testable without a running application.
2. **A `*.client.ts` never imports a `*.service.ts`.** ESLint enforces this —
   they run in different processes and different privilege domains.
3. **Business rules live here, not in handlers and not in components.** If an
   IPC handler contains an `if`, that `if` is in the wrong file.
4. **One folder per bounded context**, matching the `<domain>:` prefix of its
   IPC channels.

## Folder status

| Folder      | Sprint | Status      |
| ----------- | ------ | ----------- |
| `system/`   | 1      | Implemented |
| `order/`    | 2      | Reserved    |
| `sqlite/`   | 2      | Reserved    |
| `settings/` | 2      | Reserved    |
| `printer/`  | 3      | Reserved    |
| `receipt/`  | 3      | Reserved    |
| `sync/`     | 4      | Reserved    |
