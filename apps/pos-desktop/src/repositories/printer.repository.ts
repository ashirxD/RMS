import type { PrinterDto, PrinterRole } from '@rms/shared-types';

import type { Printer } from '@/domain/printer/printer';

/**
 * Printer configuration.
 *
 * Returns the `Printer` domain entity (Stage 2), not a bag of fields — a
 * caller building one from unchecked input goes through `Printer.create()`
 * and its invariants (paper width, default-requires-active, network-needs-
 * host), the same as every other repository in this codebase.
 *
 * `PrinterRole` / `PrinterConnectionType` used to be declared in this file,
 * back when no domain model existed for them to describe. They now live in
 * `@rms/shared-types`, alongside `PrinterDto`, the same place `MenuItem`
 * gets `UnitOfMeasure` from — a port should depend on domain vocabulary, not
 * define it.
 */
export interface PrinterRepository {
  findAll(): readonly Printer[];
  findById(id: string): Printer | null;
  findDefaultForRole(role: PrinterRole): Printer | null;
  insert(record: PrinterDto): void;
  update(record: PrinterDto): void;
  /**
   * Clears whichever printer currently holds the default for this role.
   *
   * A no-op if none does. Exists so a future `PrinterService.setDefault()`
   * can call this, then `update()` the new default, inside one
   * `transactions.run()` — without it, setting a new default while one
   * already exists would fail `ux_printers_default_role` outright.
   */
  clearDefaultForRole(role: PrinterRole, updatedAt: string): void;
  count(): number;
}
