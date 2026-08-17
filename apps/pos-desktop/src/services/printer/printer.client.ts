import type { CreatePrinterInput, PrinterDto, UpdatePrinterInput } from '@rms/shared-types';

import { getBridge, unwrapIpcResult } from '@/ipc/renderer/ipc-client';

/**
 * Renderer-side facade for printer *configuration*.
 *
 * Configuration only. This client knows nothing about bytes, ESC/POS, device
 * discovery or print queues — that transport layer is a separate concern that
 * `services/printer/README.md` reserves for the printing sprint, and it will
 * sit beside the configuration service rather than replace it.
 *
 * There is deliberately no `delete`: printers are removed by setting
 * `isActive: false` through `update`, matching every other master-data table.
 * `setDefault` is its own operation rather than a flag on `update` because the
 * service must clear the previous holder of the unique per-role default in the
 * same transaction.
 */
export interface PrinterClient {
  list(): Promise<readonly PrinterDto[]>;
  create(input: CreatePrinterInput): Promise<PrinterDto>;
  update(input: UpdatePrinterInput): Promise<PrinterDto>;
  setDefault(id: string): Promise<PrinterDto>;
}

export function createPrinterClient(): PrinterClient {
  return {
    async list(): Promise<readonly PrinterDto[]> {
      return unwrapIpcResult(await getBridge().printer.list());
    },
    async create(input: CreatePrinterInput): Promise<PrinterDto> {
      return unwrapIpcResult(await getBridge().printer.create(input));
    },
    async update(input: UpdatePrinterInput): Promise<PrinterDto> {
      return unwrapIpcResult(await getBridge().printer.update(input));
    },
    async setDefault(id: string): Promise<PrinterDto> {
      return unwrapIpcResult(await getBridge().printer.setDefault({ id }));
    },
  };
}
