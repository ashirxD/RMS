/**
 * @rms/receipt-templates
 *
 * Reserved for Sprint 3 (Receipt Printing). Intentionally empty.
 *
 * When implemented, this package will hold *declarative* receipt layouts — an
 * ordered list of blocks (text, divider, key/value row, barcode, cut) with
 * alignment and emphasis. It must contain no printer driver code and no ESC/POS
 * byte sequences: those belong to the printer adapter in
 * `apps/pos-desktop/src/services/printer/`.
 *
 * Keeping layout separate from transport is what lets the same receipt render
 * to a thermal printer, a PDF for emailing, and an HTML preview in the admin
 * panel without duplicating the layout three times.
 *
 * See `packages/receipt-templates/README.md`.
 */

export const RECEIPT_TEMPLATES_PACKAGE_VERSION = '0.1.0';
