import {
  APP_ERROR_CODES,
  UNITS_OF_MEASURE,
  type CreateCategoryInput,
  type CreateMenuItemInput,
  type MenuDto,
  type SetItemAvailabilityInput,
  type UpdateCategoryInput,
  type UpdateMenuItemInput,
} from '@rms/shared-types';
import { AppError, createId, nowIso } from '@rms/shared-utils';

import { Category } from '@/domain/menu/category';
import { MenuItem } from '@/domain/menu/menu-item';
import { Money } from '@/domain/money/money';
import type { Logger } from '@/electron/main/logging/logger';
import type { CategoryRepository, MenuItemRepository } from '@/repositories/menu.repository';
import type { TaxSettingRepository } from '@/repositories/settings.repository';

import type { SettingsService } from '../settings/settings.service';
import type { TransactionService } from '../sqlite/transaction.service';

export interface MenuServiceDependencies {
  readonly categories: CategoryRepository;
  readonly menuItems: MenuItemRepository;
  readonly taxSettings: TaxSettingRepository;
  readonly settings: SettingsService;
  readonly transactions: TransactionService;
  readonly logger: Logger;
}

export interface MenuService {
  getMenu(): MenuDto;
  createCategory(input: CreateCategoryInput): MenuDto;
  updateCategory(input: UpdateCategoryInput): MenuDto;
  deleteCategory(id: string): MenuDto;
  createItem(input: CreateMenuItemInput): MenuDto;
  updateItem(input: UpdateMenuItemInput): MenuDto;
  deleteItem(id: string): MenuDto;
  setItemAvailability(input: SetItemAvailabilityInput): MenuDto;
}

export function createMenuService(dependencies: MenuServiceDependencies): MenuService {
  const logger = dependencies.logger.child('menu');

  function read(): MenuDto {
    const currency = dependencies.settings.currency();
    return {
      categories: dependencies.categories.findAllLive().map((category) => category.toDto()),
      items: dependencies.menuItems.findAllLive(currency).map((item) => item.toDto()),
    };
  }

  function requireCategory(id: string): Category {
    const category = dependencies.categories.findById(id);
    if (category === null) {
      throw new AppError(
        APP_ERROR_CODES.MENU_CATEGORY_NOT_FOUND,
        'That category no longer exists.',
      );
    }
    return category;
  }

  function requireItem(id: string): MenuItem {
    const item = dependencies.menuItems.findById(id, dependencies.settings.currency());
    if (item === null) {
      throw new AppError(APP_ERROR_CODES.MENU_ITEM_NOT_FOUND, 'That menu item no longer exists.');
    }
    return item;
  }

  function assertTaxExists(taxSettingId: string | null | undefined): string | null {
    if (taxSettingId === null || taxSettingId === undefined) {
      return null;
    }
    if (dependencies.taxSettings.findById(taxSettingId) === null) {
      throw new AppError(APP_ERROR_CODES.MENU_INVALID, 'That tax rate no longer exists.');
    }
    return taxSettingId;
  }

  function normaliseSku(sku: string | null | undefined): string | null {
    const trimmed = sku?.trim() ?? '';
    // An empty string would collide on the second insert under the partial
    // unique index, so it is stored as NULL — "this item has no barcode".
    return trimmed.length === 0 ? null : trimmed;
  }

  return {
    getMenu: read,

    createCategory(input: CreateCategoryInput): MenuDto {
      const now = nowIso();
      const category = Category.create({
        id: createId(),
        parentId: input.parentId ?? null,
        name: input.name.trim(),
        description: input.description ?? null,
        colorHex: input.colorHex ?? null,
        sortOrder: input.sortOrder ?? dependencies.categories.nextSortOrder(),
        isActive: true,
        createdAt: now,
        updatedAt: now,
      });

      dependencies.transactions.run(() => {
        if (category.parentId !== null) {
          requireCategory(category.parentId);
        }
        dependencies.categories.insert(category.toDto());
      });

      logger.info('Category created', { id: category.id });
      return read();
    },

    updateCategory(input: UpdateCategoryInput): MenuDto {
      dependencies.transactions.run(() => {
        const existing = requireCategory(input.id);
        if (input.parentId !== null && input.parentId !== undefined) {
          if (input.parentId === input.id) {
            throw new AppError(
              APP_ERROR_CODES.MENU_INVALID,
              'A category cannot be its own parent.',
            );
          }
          requireCategory(input.parentId);
        }
        const next = Category.create({
          ...existing.toDto(),
          parentId: input.parentId ?? null,
          name: input.name.trim(),
          description: input.description ?? null,
          colorHex: input.colorHex ?? null,
          sortOrder: input.sortOrder ?? existing.sortOrder,
          isActive: input.isActive,
          updatedAt: nowIso(),
        });
        dependencies.categories.update(next.toDto());
      });

      return read();
    },

    deleteCategory(id: string): MenuDto {
      dependencies.transactions.run(() => {
        requireCategory(id);
        /*
         * Enforced here because the database cannot.
         *
         * `ON DELETE RESTRICT` fires only on hard deletes, and this schema
         * never performs one — so soft-deleting a category would leave its
         * items live and sellable while invisible in the category-grouped UI,
         * and `foreign_key_check` would still report the database as healthy.
         */
        if (dependencies.menuItems.countLiveByCategory(id) > 0) {
          throw new AppError(
            APP_ERROR_CODES.MENU_CATEGORY_NOT_EMPTY,
            'Move or remove the items in this category before deleting it.',
          );
        }
        if (dependencies.categories.countLiveChildren(id) > 0) {
          throw new AppError(
            APP_ERROR_CODES.MENU_CATEGORY_NOT_EMPTY,
            'Remove the sub-categories of this category before deleting it.',
          );
        }
        dependencies.categories.softDelete(id, nowIso());
      });

      logger.info('Category deleted', { id });
      return read();
    },

    createItem(input: CreateMenuItemInput): MenuDto {
      const currency = dependencies.settings.currency();
      const now = nowIso();
      const unitOfMeasure = input.unitOfMeasure ?? UNITS_OF_MEASURE.EACH;

      const item = MenuItem.create({
        id: createId(),
        categoryId: input.categoryId,
        sku: normaliseSku(input.sku),
        name: input.name.trim(),
        description: input.description ?? null,
        price: Money.of(input.priceMinor, currency),
        taxSettingId: input.taxSettingId ?? null,
        unitOfMeasure,
        isSoldByWeight: input.isSoldByWeight ?? false,
        isAvailable: true,
        isActive: true,
        preparationSeconds: input.preparationSeconds ?? null,
        sortOrder: input.sortOrder ?? dependencies.menuItems.nextSortOrder(input.categoryId),
        colorHex: input.colorHex ?? null,
        createdAt: now,
        updatedAt: now,
      });

      dependencies.transactions.run(() => {
        requireCategory(item.categoryId);
        assertTaxExists(item.taxSettingId);
        dependencies.menuItems.insert(item.toDto());
      });

      logger.info('Menu item created', { id: item.id });
      return read();
    },

    updateItem(input: UpdateMenuItemInput): MenuDto {
      const currency = dependencies.settings.currency();

      dependencies.transactions.run(() => {
        const existing = requireItem(input.id);
        requireCategory(input.categoryId);
        assertTaxExists(input.taxSettingId);

        const next = MenuItem.create({
          ...existing.toDto(),
          categoryId: input.categoryId,
          sku: normaliseSku(input.sku),
          name: input.name.trim(),
          description: input.description ?? null,
          price: Money.of(input.priceMinor, currency),
          taxSettingId: input.taxSettingId ?? null,
          unitOfMeasure: input.unitOfMeasure ?? existing.unitOfMeasure,
          isSoldByWeight: input.isSoldByWeight ?? existing.isSoldByWeight,
          isAvailable: input.isAvailable,
          isActive: input.isActive,
          preparationSeconds: input.preparationSeconds ?? null,
          sortOrder: input.sortOrder ?? existing.sortOrder,
          colorHex: input.colorHex ?? null,
          updatedAt: nowIso(),
        });
        dependencies.menuItems.update(next.toDto());
      });

      return read();
    },

    deleteItem(id: string): MenuDto {
      dependencies.transactions.run(() => {
        requireItem(id);
        dependencies.menuItems.softDelete(id, nowIso());
      });
      logger.info('Menu item deleted', { id });
      return read();
    },

    setItemAvailability(input: SetItemAvailabilityInput): MenuDto {
      dependencies.transactions.run(() => {
        requireItem(input.id);
        dependencies.menuItems.setAvailability(input.id, input.isAvailable, nowIso());
      });
      return read();
    },
  };
}
