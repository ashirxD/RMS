import type {
  PrinterRecord,
  PrinterRepository,
  PrinterRole,
} from '@/repositories/printer.repository';

import { toPrinterRecord, toSqliteBoolean } from '../mappers';
import { parseRow, parseRows, printerRowSchema } from '../rows';
import { readScalarNumber } from '../scalar';
import { TABLES } from '../schema';
import { prepared, type DatabaseAccessor } from '../statement-cache';

const PRINTER_COLUMNS = `id, name, connection_type, device_path, host, port, role,
  paper_width_mm, characters_per_line, codepage, is_default, is_active, created_at, updated_at,
  location, auto_cut, cash_drawer_pulse, copies`;

export function createPrinterSqliteRepository(getDb: DatabaseAccessor): PrinterRepository {
  return {
    findAll(): readonly PrinterRecord[] {
      const rows = prepared(
        getDb(),
        `SELECT ${PRINTER_COLUMNS} FROM ${TABLES.PRINTERS} ORDER BY role, name`,
      ).all();
      return parseRows(printerRowSchema, rows, TABLES.PRINTERS).map(toPrinterRecord);
    },

    findDefaultForRole(role: PrinterRole): PrinterRecord | null {
      // `ux_printers_default_role` guarantees at most one default per role.
      const row = prepared(
        getDb(),
        `SELECT ${PRINTER_COLUMNS} FROM ${TABLES.PRINTERS}
          WHERE role = ? AND is_default = 1 AND is_active = 1`,
      ).get(role);
      return row === undefined
        ? null
        : toPrinterRecord(parseRow(printerRowSchema, row, TABLES.PRINTERS));
    },

    insert(record: PrinterRecord): void {
      prepared(
        getDb(),
        `INSERT INTO ${TABLES.PRINTERS}
           (id, name, connection_type, device_path, host, port, role, paper_width_mm,
            characters_per_line, codepage, is_default, is_active, created_at, updated_at,
            location, auto_cut, cash_drawer_pulse, copies)
         VALUES (@id, @name, @connectionType, @devicePath, @host, @port, @role, @paperWidthMm,
                 @charactersPerLine, @codepage, @isDefault, @isActive, @createdAt, @updatedAt,
                 @location, @autoCut, @cashDrawerPulse, @copies)`,
      ).run({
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
      });
    },

    count(): number {
      const row = prepared(getDb(), `SELECT count(*) AS n FROM ${TABLES.PRINTERS}`).get();
      return readScalarNumber(row);
    },
  };
}
