import { z } from 'zod';

import { IPC_CHANNELS } from '@rms/shared-types';

import type { MenuService } from '@/services/menu/menu.service';

import type { IpcRouter } from '../ipc-router';

const identifier = z.uuid();
const colorHex = z
  .string()
  .regex(/^#[0-9a-fA-F]{6}$/)
  .nullable()
  .optional();

const unitOfMeasure = z.enum(['each', 'gram', 'kilogram', 'millilitre', 'litre']);

const createCategorySchema = z.object({
  name: z.string().trim().min(1).max(80),
  parentId: identifier.nullable().optional(),
  description: z.string().max(500).nullable().optional(),
  colorHex,
  sortOrder: z.number().int().min(0).optional(),
});

const updateCategorySchema = createCategorySchema.extend({
  id: identifier,
  isActive: z.boolean(),
});

const createItemSchema = z.object({
  categoryId: identifier,
  name: z.string().trim().min(1).max(120),
  // Integer minor units. `.int()` is the boundary that stops a float reaching
  // a column the STRICT schema would reject anyway — rejected here with a
  // useful message rather than a driver error.
  priceMinor: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER),
  sku: z.string().max(64).nullable().optional(),
  description: z.string().max(500).nullable().optional(),
  taxSettingId: identifier.nullable().optional(),
  unitOfMeasure: unitOfMeasure.optional(),
  isSoldByWeight: z.boolean().optional(),
  preparationSeconds: z.number().int().min(0).max(86_400).nullable().optional(),
  sortOrder: z.number().int().min(0).optional(),
  colorHex,
});

const updateItemSchema = createItemSchema.extend({
  id: identifier,
  isAvailable: z.boolean(),
  isActive: z.boolean(),
});

const identifierPayload = z.object({ id: identifier });

const availabilitySchema = z.object({ id: identifier, isAvailable: z.boolean() });

export interface MenuHandlerDependencies {
  readonly menuService: MenuService;
}

/**
 * Controllers only: translate a validated message into a service call.
 *
 * No branching and no rules here — if an `if` appears in this file it belongs
 * in `MenuService`.
 */
export function registerMenuHandlers(
  router: IpcRouter,
  dependencies: MenuHandlerDependencies,
): void {
  const { menuService } = dependencies;

  router.register(IPC_CHANNELS.MENU_GET_MENU, z.undefined(), () => menuService.getMenu());

  router.register(IPC_CHANNELS.MENU_CREATE_CATEGORY, createCategorySchema, (payload) =>
    menuService.createCategory(payload),
  );
  router.register(IPC_CHANNELS.MENU_UPDATE_CATEGORY, updateCategorySchema, (payload) =>
    menuService.updateCategory(payload),
  );
  router.register(IPC_CHANNELS.MENU_DELETE_CATEGORY, identifierPayload, (payload) =>
    menuService.deleteCategory(payload.id),
  );

  router.register(IPC_CHANNELS.MENU_CREATE_ITEM, createItemSchema, (payload) =>
    menuService.createItem(payload),
  );
  router.register(IPC_CHANNELS.MENU_UPDATE_ITEM, updateItemSchema, (payload) =>
    menuService.updateItem(payload),
  );
  router.register(IPC_CHANNELS.MENU_DELETE_ITEM, identifierPayload, (payload) =>
    menuService.deleteItem(payload.id),
  );
  router.register(IPC_CHANNELS.MENU_SET_ITEM_AVAILABILITY, availabilitySchema, (payload) =>
    menuService.setItemAvailability(payload),
  );
}
