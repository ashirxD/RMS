import {
  APP_ERROR_CODES,
  PRINTER_CONNECTION_TYPES,
  PRINTER_ROLES,
  type PrinterConnectionType,
  type PrinterDto,
  type PrinterRole,
} from '@rms/shared-types';
import { AppError } from '@rms/shared-utils';

import { PaperWidth } from './paper-width';

interface PrinterState {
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

const MAX_NAME_LENGTH = 60;
const MAX_LOCATION_LENGTH = 60;
const MIN_PORT = 1;
const MAX_PORT = 65535;
const MIN_COPIES = 1;
const MAX_COPIES = 9;

/**
 * A configured printer: receipt, kitchen, bar or label.
 *
 * State lives in a `#private` field so the class is structurally
 * incompatible with `PrinterDto`, matching every other entity in this
 * codebase — a mapper that forgets `.toDto()` is a compile error, not a
 * runtime prototype-stripping surprise.
 */
export class Printer {
  #state: PrinterState;

  private constructor(state: PrinterState) {
    this.#state = state;
  }

  public static create(state: PrinterState): Printer {
    Printer.assertValidName(state.name);
    Printer.assertValidRole(state.role);
    Printer.assertValidConnectionType(state.connectionType);
    Printer.assertValidLocation(state.location);
    if (!PaperWidth.isValid(state.paperWidthMm)) {
      throw new AppError(APP_ERROR_CODES.PRINTER_INVALID, 'That paper width is not supported.');
    }
    if (!Number.isSafeInteger(state.charactersPerLine) || state.charactersPerLine <= 0) {
      throw new AppError(
        APP_ERROR_CODES.PRINTER_INVALID,
        'Characters per line must be a positive whole number.',
      );
    }
    if (
      state.port !== null &&
      (!Number.isSafeInteger(state.port) || state.port < MIN_PORT || state.port > MAX_PORT)
    ) {
      throw new AppError(APP_ERROR_CODES.PRINTER_INVALID, 'That port number is not valid.');
    }
    if (
      !Number.isSafeInteger(state.copies) ||
      state.copies < MIN_COPIES ||
      state.copies > MAX_COPIES
    ) {
      throw new AppError(
        APP_ERROR_CODES.PRINTER_INVALID,
        `Copies must be between ${String(MIN_COPIES)} and ${String(MAX_COPIES)}.`,
      );
    }
    // A network printer with no address is unreachable — this is a fresh
    // entity with no shipped behaviour to preserve, so the rule is enforced
    // outright rather than left to a service to catch later.
    if (
      state.connectionType === PRINTER_CONNECTION_TYPES.NETWORK &&
      (state.host === null || state.host.trim().length === 0)
    ) {
      throw new AppError(
        APP_ERROR_CODES.PRINTER_INVALID,
        'A network printer requires a host address.',
      );
    }
    Printer.assertDefaultRequiresActive(state.isDefault, state.isActive);
    return new Printer(state);
  }

  public static assertValidName(name: string): void {
    const trimmed = name.trim();
    if (trimmed.length === 0 || trimmed.length > MAX_NAME_LENGTH) {
      throw new AppError(
        APP_ERROR_CODES.PRINTER_INVALID,
        `A printer name must be between 1 and ${String(MAX_NAME_LENGTH)} characters.`,
      );
    }
  }

  public static assertValidLocation(location: string | null): void {
    if (location === null) {
      return;
    }
    const trimmed = location.trim();
    if (trimmed.length === 0 || trimmed.length > MAX_LOCATION_LENGTH) {
      throw new AppError(
        APP_ERROR_CODES.PRINTER_INVALID,
        `A printer location must be between 1 and ${String(MAX_LOCATION_LENGTH)} characters.`,
      );
    }
  }

  public static assertValidRole(role: PrinterRole): void {
    if (!Object.values(PRINTER_ROLES).includes(role)) {
      throw new AppError(APP_ERROR_CODES.PRINTER_INVALID, 'That printer role is not recognised.');
    }
  }

  public static assertValidConnectionType(connectionType: PrinterConnectionType): void {
    if (!Object.values(PRINTER_CONNECTION_TYPES).includes(connectionType)) {
      throw new AppError(
        APP_ERROR_CODES.PRINTER_INVALID,
        'That connection type is not recognised.',
      );
    }
  }

  /** An inactive printer cannot be anyone's default — it would silently swallow tickets. */
  public static assertDefaultRequiresActive(isDefault: boolean, isActive: boolean): void {
    if (isDefault && !isActive) {
      throw new AppError(
        APP_ERROR_CODES.PRINTER_INVALID,
        'An inactive printer cannot be made the default.',
      );
    }
  }

  public get id(): string {
    return this.#state.id;
  }
  public get name(): string {
    return this.#state.name;
  }
  public get connectionType(): PrinterConnectionType {
    return this.#state.connectionType;
  }
  public get devicePath(): string | null {
    return this.#state.devicePath;
  }
  public get host(): string | null {
    return this.#state.host;
  }
  public get port(): number | null {
    return this.#state.port;
  }
  public get role(): PrinterRole {
    return this.#state.role;
  }
  public get paperWidthMm(): number {
    return this.#state.paperWidthMm;
  }
  public get charactersPerLine(): number {
    return this.#state.charactersPerLine;
  }
  public get isDefault(): boolean {
    return this.#state.isDefault;
  }
  public get isActive(): boolean {
    return this.#state.isActive;
  }
  public get location(): string | null {
    return this.#state.location;
  }
  public get copies(): number {
    return this.#state.copies;
  }

  public activate(updatedAt: string): Printer {
    return new Printer({ ...this.#state, isActive: true, updatedAt });
  }

  /**
   * Deactivating also clears `isDefault` in the same step, rather than
   * leaving the caller to remember to clear it separately — "turn this
   * printer off" should never leave it as anyone's silently-broken default.
   */
  public deactivate(updatedAt: string): Printer {
    return new Printer({ ...this.#state, isActive: false, isDefault: false, updatedAt });
  }

  public setAsDefault(updatedAt: string): Printer {
    Printer.assertDefaultRequiresActive(true, this.#state.isActive);
    return new Printer({ ...this.#state, isDefault: true, updatedAt });
  }

  public clearDefault(updatedAt: string): Printer {
    return new Printer({ ...this.#state, isDefault: false, updatedAt });
  }

  public toDto(): PrinterDto {
    return { ...this.#state };
  }
}
