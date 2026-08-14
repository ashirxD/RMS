import {
  APP_ERROR_CODES,
  PRINTER_ROLES,
  UNITS_OF_MEASURE,
  type CategoryDto,
  type CreateCategoryInput,
  type CreateMenuItemInput,
  type MenuDto,
  type MenuItemDto,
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
import type { PrinterRepository } from '@/repositories/printer.repository';
import type { TaxSettingRepository } from '@/repositories/settings.repository';

import type { SettingsService } from '../settings/settings.service';
import type { TransactionService } from '../sqlite/transaction.service';

export interface MenuServiceDependencies {
  readonly categories: CategoryRepository;
  readonly menuItems: MenuItemRepository;
  readonly taxSettings: TaxSettingRepository;
  readonly printers: PrinterRepository;
  readonly settings: SettingsService;
  readonly transactions: TransactionService;
  readonly logger: Logger;
}

export interface MenuService {
  getMenu(): MenuDto;
  /** Single-entity reads, for an edit form that wants one record by id. */
  getCategory(id: string): CategoryDto;
  getItem(id: string): MenuItemDto;
  createCategory(input: CreateCategoryInput): MenuDto;
  updateCategory(input: UpdateCategoryInput): MenuDto;
  deleteCategory(id: string): MenuDto;
  /** Toggle the admin lifecycle flag. Also reachable via `updateCategory`. */
  setCategoryActive(id: string, isActive: boolean): MenuDto;
  changeCategoryOrder(id: string, sortOrder: number): MenuDto;
  createItem(input: CreateMenuItemInput): MenuDto;
  updateItem(input: UpdateMenuItemInput): MenuDto;
  deleteItem(id: string): MenuDto;
  setItemAvailability(input: SetItemAvailabilityInput): MenuDto;
  setItemActive(id: string, isActive: boolean): MenuDto;
  changeItemOrder(id: string, sortOrder: number): MenuDto;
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

  /**
   * A supplied kitchen printer must exist and actually be a kitchen printer —
   * routing a ticket to a receipt or label device would silently never reach
   * the kitchen. Mirrors `assertTaxExists`; the shape check (non-empty) is the
   * domain's (`MenuItem.assertValidKitchenPrinterId`), this is the existence
   * and role check the domain deliberately cannot make.
   */
  function assertKitchenPrinterExists(kitchenPrinterId: string | null): void {
    if (kitchenPrinterId === null) {
      return;
    }
    const printer = dependencies.printers.findById(kitchenPrinterId);
    if (printer === null) {
      throw new AppError(APP_ERROR_CODES.MENU_INVALID, 'That kitchen printer no longer exists.');
    }
    if (printer.role !== PRINTER_ROLES.KITCHEN) {
      throw new AppError(
        APP_ERROR_CODES.MENU_INVALID,
        'The selected printer is not a kitchen printer.',
      );
    }
  }

  function normaliseOptional(value: string | null | undefined): string | null {
    const trimmed = value?.trim() ?? '';
    // An empty string would collide on the second insert under a partial unique
    // index (sku, barcode), so it is stored as NULL — "this item has no code".
    return trimmed.length === 0 ? null : trimmed;
  }

  /**
   * Partial-update semantics, applied uniformly across every editable field.
   *
   * An **omitted** field (`undefined`) keeps whatever is stored; an **explicit
   * `null`** clears it. `??` cannot express that distinction — it treats a
   * deliberate `null` as "not supplied", which makes clearing a nullable field
   * impossible while silently wiping any field the caller simply did not send.
   * That is how an uploaded image used to disappear on an unrelated edit.
   */
  function patch<T>(supplied: T | undefined, current: T): T {
    // An `if`, not a ternary: `prefer-nullish-coalescing` cannot tell that `T`
    // may itself include `null` here and would suggest `??`, which is precisely
    // the collapse this helper exists to prevent.
    if (supplied === undefined) {
      return current;
    }
    return supplied;
  }

  /** Rebuild a `MenuItem` from its DTO, re-materialising `price` as `Money`. */
  function rehydrateItem(
    existing: MenuItem,
    changes: { isActive?: boolean; sortOrder?: number },
  ): MenuItem {
    const dto = existing.toDto();
    return MenuItem.create({
      ...dto,
      price: Money.of(dto.price.amountMinor, dto.price.currency),
      isActive: changes.isActive ?? dto.isActive,
      sortOrder: changes.sortOrder ?? dto.sortOrder,
      updatedAt: nowIso(),
    });
  }

  return {
    getMenu: read,

    getCategory(id: string): CategoryDto {
      return requireCategory(id).toDto();
    },

    getItem(id: string): MenuItemDto {
      return requireItem(id).toDto();
    },

    createCategory(input: CreateCategoryInput): MenuDto {
      const now = nowIso();
      const category = Category.create({
        id: createId(),
        parentId: input.parentId ?? null,
        name: input.name.trim(),
        description: input.description ?? null,
        colorHex: input.colorHex ?? null,
        imagePath: input.imagePath ?? null,
        icon: input.icon ?? null,
        isVisible: input.isVisible ?? true,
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
        const current = existing.toDto();
        const next = Category.create({
          ...current,
          parentId: patch(input.parentId, current.parentId),
          name: input.name.trim(),
          description: patch(input.description, current.description),
          colorHex: patch(input.colorHex, current.colorHex),
          imagePath: patch(input.imagePath, current.imagePath),
          icon: patch(input.icon, current.icon),
          isVisible: patch(input.isVisible, current.isVisible),
          sortOrder: patch(input.sortOrder, current.sortOrder),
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

    setCategoryActive(id: string, isActive: boolean): MenuDto {
      dependencies.transactions.run(() => {
        const existing = requireCategory(id);
        const now = nowIso();
        const next = isActive ? existing.activate(now) : existing.deactivate(now);
        dependencies.categories.update(next.toDto());
      });
      return read();
    },

    changeCategoryOrder(id: string, sortOrder: number): MenuDto {
      dependencies.transactions.run(() => {
        const existing = requireCategory(id);
        // `Category.create` re-validates the sort order (whole number >= 0).
        const next = Category.create({ ...existing.toDto(), sortOrder, updatedAt: nowIso() });
        dependencies.categories.update(next.toDto());
      });
      return read();
    },

    createItem(input: CreateMenuItemInput): MenuDto {
      const currency = dependencies.settings.currency();
      const now = nowIso();
      const unitOfMeasure = input.unitOfMeasure ?? UNITS_OF_MEASURE.EACH;
      const kitchenPrinterId = normaliseOptional(input.kitchenPrinterId);

      const item = MenuItem.create({
        id: createId(),
        categoryId: input.categoryId,
        sku: normaliseOptional(input.sku),
        barcode: normaliseOptional(input.barcode),
        name: input.name.trim(),
        description: input.description ?? null,
        price: Money.of(input.priceMinor, currency),
        costPriceMinor: input.costPriceMinor ?? null,
        taxSettingId: input.taxSettingId ?? null,
        kitchenPrinterId,
        unitOfMeasure,
        isSoldByWeight: input.isSoldByWeight ?? false,
        isAvailable: true,
        isActive: true,
        isFeatured: input.isFeatured ?? false,
        preparationSeconds: input.preparationSeconds ?? null,
        sortOrder: input.sortOrder ?? dependencies.menuItems.nextSortOrder(input.categoryId),
        colorHex: input.colorHex ?? null,
        imagePath: input.imagePath ?? null,
        size: input.size ?? null,
        createdAt: now,
        updatedAt: now,
      });

      dependencies.transactions.run(() => {
        requireCategory(item.categoryId);
        assertTaxExists(item.taxSettingId);
        assertKitchenPrinterExists(kitchenPrinterId);
        dependencies.menuItems.insert(item.toDto());
      });

      logger.info('Menu item created', { id: item.id });
      return read();
    },

    updateItem(input: UpdateMenuItemInput): MenuDto {
      const currency = dependencies.settings.currency();

      dependencies.transactions.run(() => {
        const existing = requireItem(input.id);
        const current = existing.toDto();
        requireCategory(input.categoryId);

        // Resolved against the stored values first, so the existence checks
        // run on what will actually be persisted rather than on the raw input.
        const taxSettingId = patch(input.taxSettingId, current.taxSettingId);
        const kitchenPrinterId =
          input.kitchenPrinterId !== undefined
            ? normaliseOptional(input.kitchenPrinterId)
            : current.kitchenPrinterId;
        assertTaxExists(taxSettingId);
        assertKitchenPrinterExists(kitchenPrinterId);

        const next = MenuItem.create({
          ...current,
          categoryId: input.categoryId,
          sku: input.sku !== undefined ? normaliseOptional(input.sku) : current.sku,
          barcode: input.barcode !== undefined ? normaliseOptional(input.barcode) : current.barcode,
          name: input.name.trim(),
          description: patch(input.description, current.description),
          price: Money.of(input.priceMinor, currency),
          costPriceMinor: patch(input.costPriceMinor, current.costPriceMinor),
          taxSettingId,
          kitchenPrinterId,
          unitOfMeasure: patch(input.unitOfMeasure, current.unitOfMeasure),
          isSoldByWeight: patch(input.isSoldByWeight, current.isSoldByWeight),
          isAvailable: input.isAvailable,
          isActive: input.isActive,
          isFeatured: patch(input.isFeatured, current.isFeatured),
          preparationSeconds: patch(input.preparationSeconds, current.preparationSeconds),
          sortOrder: patch(input.sortOrder, current.sortOrder),
          colorHex: patch(input.colorHex, current.colorHex),
          imagePath: patch(input.imagePath, current.imagePath),
          size: patch(input.size, current.size),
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

    setItemActive(id: string, isActive: boolean): MenuDto {
      dependencies.transactions.run(() => {
        const existing = requireItem(id);
        dependencies.menuItems.update(rehydrateItem(existing, { isActive }).toDto());
      });
      return read();
    },

    changeItemOrder(id: string, sortOrder: number): MenuDto {
      dependencies.transactions.run(() => {
        const existing = requireItem(id);
        dependencies.menuItems.update(rehydrateItem(existing, { sortOrder }).toDto());
      });
      return read();
    },
  };
}
