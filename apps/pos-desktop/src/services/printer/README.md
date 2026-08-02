# `services/printer`

**Sprint 3. Reserved.**

Transport to the attached thermal printer. Knows about bytes, devices and
queues — never about what a receipt says.

## Planned contents

| File                   | Responsibility                                                |
| ---------------------- | ------------------------------------------------------------- |
| `printer.service.ts`   | Use cases: `print`, `reprint`, `openCashDrawer`, `getStatus`. |
| `escpos-encoder.ts`    | Renders a `@rms/receipt-templates` layout into ESC/POS bytes. |
| `printer-discovery.ts` | Enumerates USB / serial / Windows spooler devices.            |
| `print-queue.ts`       | Durable, ordered queue with retry.                            |

## Design constraints

- **Printing is asynchronous and never blocks order completion.** A jammed or
  out-of-paper printer must not prevent an order being saved and paid. The
  order commits; the print job queues.
- **The queue is durable.** It lives in SQLite, so a crash between "order
  saved" and "receipt printed" is recoverable — the job is still there on
  restart.
- **Reprint is a first-class operation**, not a re-run of the original print
  path. It renders from the _stored_ order and the _stored_ template version, so
  a duplicate issued a month later is byte-identical to the original.
- **Layout stays in `@rms/receipt-templates`.** This folder converts a layout to
  bytes; it does not decide what is on the paper.
