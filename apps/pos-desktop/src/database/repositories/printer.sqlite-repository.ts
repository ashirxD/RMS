import type { PrinterDto, PrinterRole } from '@rms/shared-types';

import type { Printer } from '@/domain/printer/printer';
import type { PrinterRepository } from '@/repositories/printer.repository';

import { toPrinter, toSqliteBoolean } from '../mappers';
import { parseRow, parseRows, printerRowSchema } from '../rows';
import { readScalarNumber } from '../scalar';
import { TABLES } from '../schema';
import { prepared, type DatabaseAccessor } from '../statement-cache';

const PRINTER_COLUMNS = `id, name, connection_type, device_path, host, port, role,
  paper_width_mm, characters_per_line, codepage, is_default, is_active, created_at, updated_at,
  location, auto_cut, cash_drawer_pulse, copies`;

export function createPrinterSqliteRepository(getDb: DatabaseAccessor): PrinterRepository {
  function mapRow(row: unknown): Printer {
    return toPrinter(parseRow(printerRowSchema, row, TABLES.PRINTERS));
  }

  return {
    findAll(): readonly Printer[] {
      const rows = prepared(
        getDb(),
        `SELECT ${PRINTER_COLUMNS} FROM ${TABLES.PRINTERS} ORDER BY role, name`,
      ).all();
      return parseRows(printerRowSchema, rows, TABLES.PRINTERS).map(toPrinter);
    },

    findById(id: string): Printer | null {
      const row = prepared(
        getDb(),
        `SELECT ${PRINTER_COLUMNS} FROM ${TABLES.PRINTERS} WHERE id = ?`,
      ).get(id);
      return row === undefined ? null : mapRow(row);
    },

    findDefaultForRole(role: PrinterRole): Printer | null {
      // `ux_printers_default_role` guarantees at most one default per role.
      const row = prepared(
        getDb(),
        `SELECT ${PRINTER_COLUMNS} FROM ${TABLES.PRINTERS}
          WHERE role = ? AND is_default = 1 AND is_active = 1`,
      ).get(role);
      return row === undefined ? null : mapRow(row);
    },

    insert(record: PrinterDto): void {
      prepared(
        getDb(),
        `INSERT INTO ${TABLES.PRINTERS}
           (id, name, connection_type, device_path, host, port, role, paper_width_mm,
            characters_per_line, codepage, is_default, is_active, created_at, updated_at,
            location, auto_cut, cash_drawer_pulse, copies)
         VALUES (@id, @name, @connectionType, @devicePath, @host, @port, @role, @paperWidthMm,
                 @charactersPerLine, @codepage, @isDefault, @isActive, @createdAt, @updatedAt,
                 @location, @autoCut, @cashDrawerPulse, @copies)`,
      ).run(toPrinterParameters(record));
    },

    update(record: PrinterDto): void {
      prepared(
        getDb(),
        `UPDATE ${TABLES.PRINTERS}
            SET name = @name, connection_type = @connectionType, device_path = @devicePath,
                host = @host, port = @port, role = @role, paper_width_mm = @paperWidthMm,
                characters_per_line = @charactersPerLine, codepage = @codepage,
                is_default = @isDefault, is_active = @isActive, updated_at = @updatedAt,
                location = @location, auto_cut = @autoCut, cash_drawer_pulse = @cashDrawerPulse,
                copies = @copies
          WHERE id = @id`,
      ).run(updateParameters(record));
    },

    clearDefaultForRole(role: PrinterRole, updatedAt: string): void {
      prepared(
        getDb(),
        `UPDATE ${TABLES.PRINTERS} SET is_default = 0, updated_at = ?
          WHERE role = ? AND is_default = 1`,
      ).run(updatedAt, role);
    },

    count(): number {
      const row = prepared(getDb(), `SELECT count(*) AS n FROM ${TABLES.PRINTERS}`).get();
      return readScalarNumber(row);
    },
  };
}

function toPrinterParameters(record: PrinterDto): Record<string, string | number | null> {
  return {
    id: record.id,
    name: record.name,
    connectionType: record.connectionType,
    devicePath: record.devicePath,
    host: record.host,
    port: record.port,
    role: record.role,
    paperWidthMm: record.paperWidthMm,
    charactersPerLine: record.charactersPerLine,
    codepage: record.codepage,
    isDefault: toSqliteBoolean(record.isDefault),
    isActive: toSqliteBoolean(record.isActive),
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
    location: record.location,
    autoCut: toSqliteBoolean(record.autoCut),
    cashDrawerPulse: toSqliteBoolean(record.cashDrawerPulse),
    copies: record.copies,
  };
}

/** Same fields as `toPrinterParameters`, minus `createdAt` — the UPDATE statement never sets it. */
function updateParameters(record: PrinterDto): Record<string, string | number | null> {
  const { createdAt, ...rest } = toPrinterParameters(record);
  return rest;
}
