# `services/receipt`

**Sprint 3. Reserved.**

Turns a stored order into a rendered receipt document. Sits between
`services/order` and `services/printer`.

## Planned contents

| File                 | Responsibility                                                   |
| -------------------- | ---------------------------------------------------------------- |
| `receipt.service.ts` | Builds a receipt document from an order id plus tenant branding. |
| `receipt.mapper.ts`  | Maps a domain `Order` onto the template's block model.           |
| `receipt.client.ts`  | Renderer facade for on-screen preview.                           |

## Why this is separate from `services/printer`

Two different reasons to change:

- _What the receipt says_ — tax lines, loyalty messages, legal footers, tenant
  branding — changes with the business.
- _How bytes reach the printer_ — ESC/POS dialects, device discovery, retries —
  changes with the hardware.

Coupling them means a change of printer model risks altering the tax display,
which is a compliance problem, not just a code smell.

## Design constraint

The template version used is persisted with the order. A receipt reprinted after
a branding change must reproduce the original exactly — that is a legal
requirement in most jurisdictions, not a nicety.
