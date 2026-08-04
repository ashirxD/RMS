import type {
  CreateCategoryInput,
  CreateMenuItemInput,
  MenuDto,
  SetItemAvailabilityInput,
  UpdateCategoryInput,
  UpdateMenuItemInput,
} from '@rms/shared-types';

import { getBridge, unwrapIpcResult } from '@/ipc/renderer/ipc-client';

/**
 * Renderer-side facade for the `menu` domain.
 *
 * Every mutation returns the whole menu rather than the changed row. The menu
 * is small, a write is rare, and returning the full state removes an entire
 * class of bug where the screen and the database disagree after a partial
 * update — which for a POS is the disagreement that matters most.
 */
export interface MenuClient {
  getMenu(): Promise<MenuDto>;
  createCategory(input: CreateCategoryInput): Promise<MenuDto>;
  updateCategory(input: UpdateCategoryInput): Promise<MenuDto>;
  deleteCategory(id: string): Promise<MenuDto>;
  createItem(input: CreateMenuItemInput): Promise<MenuDto>;
  updateItem(input: UpdateMenuItemInput): Promise<MenuDto>;
  deleteItem(id: string): Promise<MenuDto>;
  setItemAvailability(input: SetItemAvailabilityInput): Promise<MenuDto>;
}

export function createMenuClient(): MenuClient {
  const bridge = (): ReturnType<typeof getBridge>['menu'] => getBridge().menu;

  return {
    async getMenu(): Promise<MenuDto> {
      return unwrapIpcResult(await bridge().getMenu());
    },
    async createCategory(input: CreateCategoryInput): Promise<MenuDto> {
      return unwrapIpcResult(await bridge().createCategory(input));
    },
    async updateCategory(input: UpdateCategoryInput): Promise<MenuDto> {
      return unwrapIpcResult(await bridge().updateCategory(input));
    },
    async deleteCategory(id: string): Promise<MenuDto> {
      return unwrapIpcResult(await bridge().deleteCategory({ id }));
    },
    async createItem(input: CreateMenuItemInput): Promise<MenuDto> {
      return unwrapIpcResult(await bridge().createItem(input));
    },
    async updateItem(input: UpdateMenuItemInput): Promise<MenuDto> {
      return unwrapIpcResult(await bridge().updateItem(input));
    },
    async deleteItem(id: string): Promise<MenuDto> {
      return unwrapIpcResult(await bridge().deleteItem({ id }));
    },
    async setItemAvailability(input: SetItemAvailabilityInput): Promise<MenuDto> {
      return unwrapIpcResult(await bridge().setItemAvailability(input));
    },
  };
}
