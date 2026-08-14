import { z } from 'zod';

import { IPC_CHANNELS, PRINTER_CONNECTION_TYPES, PRINTER_ROLES } from '@rms/shared-types';

import type { PrinterService } from '@/services/printer/printer.service';

import type { IpcRouter } from '../ipc-router';

/*
 * Shape and structural range only. Paper-width limits, the copies range, and
 * the "a network printer needs a host" rule live in the `Printer` domain
 * entity, which already enforces and tests them.
 */
const printerRole = z.enum([
  PRINTER_ROLES.RECEIPT,
  PRINTER_ROLES.KITCHEN,
  PRINTER_ROLES.BAR,
  PRINTER_ROLES.LABEL,
]);

const connectionType = z.enum([
  PRINTER_CONNECTION_TYPES.USB,
  PRINTER_CONNECTION_TYPES.SERIAL,
  PRINTER_CONNECTION_TYPES.NETWORK,
  PRINTER_CONNECTION_TYPES.WINDOWS_SPOOLER,
]);

const optionalText = z.string().trim().max(200).nullable().optional();

const createPrinterSchema = z.object({
  name: z.string().trim().min(1).max(60),
  connectionType,
  role: printerRole,
  devicePath: optionalText,
  host: optionalText,
  port: z.number().int().min(1).max(65535).nullable().optional(),
  paperWidthMm: z.number().int().positive().optional(),
  charactersPerLine: z.number().int().positive().optional(),
  codepage: optionalText,
  location: optionalText,
  autoCut: z.boolean().optional(),
  cashDrawerPulse: z.boolean().optional(),
  copies: z.number().int().optional(),
  isActive: z.boolean().optional(),
});

const updatePrinterSchema = createPrinterSchema.extend({ id: z.uuid() });
const identifierPayload = z.object({ id: z.uuid() });

export interface PrinterHandlerDependencies {
  readonly printerService: PrinterService;
}

/**
 * Printer *configuration* only.
 *
 * Nothing here touches hardware: there is no test-print channel, per the
 * approved design (§9). `activate` / `deactivate` / `clearDefault` are not
 * exposed either — `isActive` rides on the update payload, and promotion is
 * `set-default`, so the UI needs no separate channel for them.
 */
export function registerPrinterHandlers(
  router: IpcRouter,
  dependencies: PrinterHandlerDependencies,
): void {
  router.register(IPC_CHANNELS.PRINTER_LIST, z.undefined(), () =>
    dependencies.printerService.list(),
  );

  router.register(IPC_CHANNELS.PRINTER_CREATE, createPrinterSchema, (payload) =>
    dependencies.printerService.create(payload),
  );

  router.register(IPC_CHANNELS.PRINTER_UPDATE, updatePrinterSchema, (payload) =>
    dependencies.printerService.update(payload),
  );

  router.register(IPC_CHANNELS.PRINTER_SET_DEFAULT, identifierPayload, (payload) =>
    dependencies.printerService.setDefault(payload.id),
  );
}
