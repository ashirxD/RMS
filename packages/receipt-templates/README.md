# @rms/receipt-templates

Printer-agnostic receipt layouts.

**Status: scaffolded, not implemented (Sprint 3).**

## Why this is a separate package

A receipt has to be produced in three different places over the life of the
product:

| Consumer           | Output                                    |
| ------------------ | ----------------------------------------- |
| `apps/pos-desktop` | ESC/POS bytes to a thermal printer        |
| `apps/backend`     | PDF, for emailed and archived copies      |
| `apps/admin-panel` | HTML preview when an owner edits branding |

If the layout lived inside the POS printer service, the other two would
reimplement it and the three would drift — customers would receive a receipt
that does not match the one printed at the counter.

## Design constraints for Sprint 3

- A template is **data**, not code: an ordered list of blocks
  (`text`, `key-value`, `divider`, `barcode`, `cut`) with alignment and
  emphasis flags.
- **No ESC/POS in this package.** Byte encoding is a transport concern and lives
  in the POS printer adapter.
- **No `Intl`/locale assumptions at build time.** Currency and date formatting
  are passed in by the caller so a single template serves every tenant.
- Templates are versioned. A receipt reprinted six months later must render
  exactly as it did when the order was placed, so the template version is
  persisted alongside the order.
