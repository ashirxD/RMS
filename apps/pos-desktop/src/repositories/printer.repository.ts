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

export interface PrinterRecord {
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
  readonly createdAt: string;
  readonly updatedAt: string;
  /** e.g. "Ground Floor" — free text, since site layouts vary. */
  readonly location: string | null;
  readonly autoCut: boolean;
  readonly cashDrawerPulse: boolean;
  readonly copies: number;
}

/**
 * Printer configuration.
 *
 * Sprint 3 needs this populated before it can print anything, and the values
 * are per-site, so they are data rather than code. No domain model yet — Sprint
 * 3 introduces one alongside the printer service.
 */
export interface PrinterRepository {
  findAll(): readonly PrinterRecord[];
  findDefaultForRole(role: PrinterRole): PrinterRecord | null;
  insert(record: PrinterRecord): void;
  count(): number;
}
