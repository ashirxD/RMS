/**
 * Which physical station a printer serves.
 *
 * Mirrors `PRINTER_ROLES` in `apps/pos-desktop/src/repositories/printer.repository.ts`
 * (Sprint 2, unchanged since — that file predates a `Printer` domain model and
 * declared these locally). Declared here, additively, so the new domain
 * class depends on `@rms/shared-types` rather than reaching into the
 * repository layer, matching how `MenuItem` depends on `UNITS_OF_MEASURE`
 * here rather than on any repository. The repository's copy is retired in
 * favour of this one once its port is rewired in Stage 3 — until then the
 * two are intentionally, temporarily duplicated rather than the Stage 1 file
 * being touched.
 */
export const PRINTER_ROLES = {
  RECEIPT: 'receipt',
  KITCHEN: 'kitchen',
  BAR: 'bar',
  LABEL: 'label',
} as const;

export type PrinterRole = (typeof PRINTER_ROLES)[keyof typeof PRINTER_ROLES];

export const PRINTER_CONNECTION_TYPES = {
  USB: 'usb',
  SERIAL: 'serial',
  NETWORK: 'network',
  WINDOWS_SPOOLER: 'windows_spooler',
} as const;

export type PrinterConnectionType =
  (typeof PRINTER_CONNECTION_TYPES)[keyof typeof PRINTER_CONNECTION_TYPES];

export interface PrinterDto {
  readonly id: string;
  readonly name: string;
  readonly connectionType: PrinterConnectionType;
  readonly devicePath: string | null;
  readonly host: string | null;
  readonly port: number | null;
  readonly role: PrinterRole;
  readonly paperWidthMm: number;
  readonly charactersPerLine: number;
  readonly codepage: string | null;
  readonly isDefault: boolean;
  readonly isActive: boolean;
  /** e.g. "Ground Floor" — free text, since site layouts vary. */
  readonly location: string | null;
  readonly autoCut: boolean;
  readonly cashDrawerPulse: boolean;
  readonly copies: number;
  readonly createdAt: string;
  readonly updatedAt: string;
}

/**
 * A new printer is always created non-default and (by default) active. Promotion
 * to default is a separate, transactional use case (`PrinterService.setDefault`)
 * because it must clear the previous holder of `ux_printers_default_role` first.
 *
 * Optional fields spell `| undefined` for `exactOptionalPropertyTypes`, as
 * elsewhere in this package; the domain applies the documented defaults
 * (80 mm paper, 48 chars/line, 1 copy, auto-cut on).
 */
export interface CreatePrinterInput {
  readonly name: string;
  readonly connectionType: PrinterConnectionType;
  readonly role: PrinterRole;
  readonly devicePath?: string | null | undefined;
  readonly host?: string | null | undefined;
  readonly port?: number | null | undefined;
  readonly paperWidthMm?: number | undefined;
  readonly charactersPerLine?: number | undefined;
  readonly codepage?: string | null | undefined;
  readonly location?: string | null | undefined;
  readonly autoCut?: boolean | undefined;
  readonly cashDrawerPulse?: boolean | undefined;
  readonly copies?: number | undefined;
  readonly isActive?: boolean | undefined;
}

export interface UpdatePrinterInput extends CreatePrinterInput {
  readonly id: string;
}
