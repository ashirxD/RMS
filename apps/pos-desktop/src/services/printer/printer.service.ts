import {
  APP_ERROR_CODES,
  type CreatePrinterInput,
  type PrinterDto,
  type UpdatePrinterInput,
} from '@rms/shared-types';
import { AppError, createId, nowIso } from '@rms/shared-utils';

import { Printer } from '@/domain/printer/printer';
import type { Logger } from '@/electron/main/logging/logger';
import type { PrinterRepository } from '@/repositories/printer.repository';

import type { TransactionService } from '../sqlite/transaction.service';

export interface PrinterServiceDependencies {
  readonly printers: PrinterRepository;
  readonly transactions: TransactionService;
  readonly logger: Logger;
}

/**
 * Printer *configuration* — the management half of the printer story.
 *
 * This is deliberately not the transport service the `services/printer` README
 * reserves: it never opens a device, encodes ESC/POS, or prints. It records
 * which printers exist and which is the default for each station, and hands a
 * resolved default to the (future) transport layer. Per sprint-3a-design.md §9
 * there is no Test Print this sprint — nothing here touches hardware I/O.
 */
export interface PrinterService {
  list(): readonly PrinterDto[];
  get(id: string): PrinterDto;
  create(input: CreatePrinterInput): PrinterDto;
  update(input: UpdatePrinterInput): PrinterDto;
  activate(id: string): PrinterDto;
  deactivate(id: string): PrinterDto;
  /**
   * Promote a printer to the default for its role, atomically clearing the
   * previous holder — see `ux_printers_default_role`, which permits at most one.
   */
  setDefault(id: string): PrinterDto;
  clearDefault(id: string): PrinterDto;
  /** Dry-run the domain invariants against a candidate configuration. Throws on invalid. */
  validateConfiguration(input: CreatePrinterInput): void;
}

export function createPrinterService(dependencies: PrinterServiceDependencies): PrinterService {
  const logger = dependencies.logger.child('printer');

  function requirePrinter(id: string): Printer {
    const printer = dependencies.printers.findById(id);
    if (printer === null) {
      throw new AppError(APP_ERROR_CODES.PRINTER_NOT_FOUND, 'That printer no longer exists.');
    }
    return printer;
  }

  /**
   * Build a fresh printer from create input. Always non-default: promotion is a
   * separate, transactional use case (`setDefault`). The domain applies and
   * enforces every invariant (paper width, copies range, network-needs-host).
   */
  function buildFromInput(
    input: CreatePrinterInput,
    identity: { id: string; createdAt: string; updatedAt: string },
  ): Printer {
    return Printer.create({
      id: identity.id,
      name: input.name.trim(),
      connectionType: input.connectionType,
      devicePath: input.devicePath ?? null,
      host: input.host ?? null,
      port: input.port ?? null,
      role: input.role,
      paperWidthMm: input.paperWidthMm ?? 80,
      charactersPerLine: input.charactersPerLine ?? 48,
      codepage: input.codepage ?? null,
      isDefault: false,
      isActive: input.isActive ?? true,
      location: input.location ?? null,
      autoCut: input.autoCut ?? true,
      cashDrawerPulse: input.cashDrawerPulse ?? false,
      copies: input.copies ?? 1,
      createdAt: identity.createdAt,
      updatedAt: identity.updatedAt,
    });
  }

  return {
    list(): readonly PrinterDto[] {
      return dependencies.printers.findAll().map((printer) => printer.toDto());
    },

    get(id: string): PrinterDto {
      return requirePrinter(id).toDto();
    },

    create(input: CreatePrinterInput): PrinterDto {
      const now = nowIso();
      const printer = buildFromInput(input, { id: createId(), createdAt: now, updatedAt: now });

      dependencies.transactions.run(() => {
        dependencies.printers.insert(printer.toDto());
      });

      logger.info('Printer created', { id: printer.id, role: printer.role });
      return printer.toDto();
    },

    update(input: UpdatePrinterInput): PrinterDto {
      return dependencies.transactions.run(() => {
        const existing = requirePrinter(input.id);
        const dto = existing.toDto();
        const nextIsActive = input.isActive ?? dto.isActive;
        /*
         * The default flag is preserved only while it still can be: a printer
         * being deactivated cannot remain a default (Printer.create would
         * reject it), and moving a default to a different role must not carry
         * the flag across — it would either collide with that role's existing
         * default or silently hijack it. In both cases the operator re-promotes
         * with setDefault(). An ordinary edit keeps the flag untouched.
         */
        const keepDefault = dto.isDefault && nextIsActive && input.role === dto.role;

        const next = Printer.create({
          ...dto,
          name: input.name.trim(),
          connectionType: input.connectionType,
          role: input.role,
          devicePath: input.devicePath !== undefined ? input.devicePath : dto.devicePath,
          host: input.host !== undefined ? input.host : dto.host,
          port: input.port !== undefined ? input.port : dto.port,
          paperWidthMm: input.paperWidthMm ?? dto.paperWidthMm,
          charactersPerLine: input.charactersPerLine ?? dto.charactersPerLine,
          codepage: input.codepage !== undefined ? input.codepage : dto.codepage,
          location: input.location !== undefined ? input.location : dto.location,
          autoCut: input.autoCut ?? dto.autoCut,
          cashDrawerPulse: input.cashDrawerPulse ?? dto.cashDrawerPulse,
          copies: input.copies ?? dto.copies,
          isActive: nextIsActive,
          isDefault: keepDefault,
          updatedAt: nowIso(),
        });
        dependencies.printers.update(next.toDto());
        return next.toDto();
      });
    },

    activate(id: string): PrinterDto {
      return dependencies.transactions.run(() => {
        const next = requirePrinter(id).activate(nowIso());
        dependencies.printers.update(next.toDto());
        return next.toDto();
      });
    },

    deactivate(id: string): PrinterDto {
      return dependencies.transactions.run(() => {
        // The domain clears `isDefault` as part of deactivating — a printer that
        // can no longer print must not stay anyone's silently-broken default.
        const next = requirePrinter(id).deactivate(nowIso());
        dependencies.printers.update(next.toDto());
        return next.toDto();
      });
    },

    setDefault(id: string): PrinterDto {
      const promoted = dependencies.transactions.run(() => {
        const now = nowIso();
        const printer = requirePrinter(id);
        // Throws PRINTER_INVALID if the printer is inactive.
        const next = printer.setAsDefault(now);
        // Clear the current default for this role first, then set the new one —
        // both inside one transaction, so a failure rolls the pair back and the
        // unique partial index is never violated in between.
        dependencies.printers.clearDefaultForRole(printer.role, now);
        dependencies.printers.update(next.toDto());
        return next;
      });
      logger.info('Default printer set', { id: promoted.id, role: promoted.role });
      return promoted.toDto();
    },

    clearDefault(id: string): PrinterDto {
      return dependencies.transactions.run(() => {
        const next = requirePrinter(id).clearDefault(nowIso());
        dependencies.printers.update(next.toDto());
        return next.toDto();
      });
    },

    validateConfiguration(input: CreatePrinterInput): void {
      // Constructing the domain object runs every invariant; the throwaway
      // identity is never persisted. Throws an AppError on an invalid config.
      buildFromInput(input, { id: createId(), createdAt: nowIso(), updatedAt: nowIso() });
    },
  };
}
