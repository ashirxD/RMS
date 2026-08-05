import type { CategoryDto, CurrencyCode, MenuItemDto } from '@rms/shared-types';

import type { Category } from '@/domain/menu/category';
import type { MenuItem } from '@/domain/menu/menu-item';
import type { CategoryRepository, MenuItemRepository } from '@/repositories/menu.repository';

import { toCategory, toMenuItem, toSqliteBoolean } from '../mappers';
import { categoryRowSchema, menuItemRowSchema, parseRow, parseRows } from '../rows';
import { readScalarNumber } from '../scalar';
import { TABLES } from '../schema';
import { prepared, type DatabaseAccessor } from '../statement-cache';

const CATEGORY_COLUMNS = `id, parent_id, name, description, color_hex, sort_order, is_active,
  created_at, updated_at, deleted_at, image_path, icon, is_visible`;

const MENU_ITEM_COLUMNS = `id, category_id, tax_setting_id, sku, name, description, price_minor,
  unit_of_measure, is_sold_by_weight, is_available, is_active, preparation_seconds, sort_order,
  color_hex, created_at, updated_at, deleted_at, barcode, cost_price_minor, image_path,
  is_featured, size, kitchen_printer_id`;

export function createCategorySqliteRepository(getDb: DatabaseAccessor): CategoryRepository {
  return {
    findAllLive(): readonly Category[] {
      const rows = prepared(
        getDb(),
        `SELECT ${CATEGORY_COLUMNS} FROM ${TABLES.CATEGORIES}
         WHERE deleted_at IS NULL ORDER BY sort_order, name`,
      ).all();
      return parseRows(categoryRowSchema, rows, TABLES.CATEGORIES).map(toCategory);
    },

    findById(id: string): Category | null {
      const row = prepared(
        getDb(),
        `SELECT ${CATEGORY_COLUMNS} FROM ${TABLES.CATEGORIES}
         WHERE id = ? AND deleted_at IS NULL`,
      ).get(id);
      return row === undefined
        ? null
        : toCategory(parseRow(categoryRowSchema, row, TABLES.CATEGORIES));
    },

    insert(record: CategoryDto): void {
      prepared(
        getDb(),
        `INSERT INTO ${TABLES.CATEGORIES}
           (id, parent_id, name, description, color_hex, sort_order, is_active, created_at,
            updated_at, image_path, icon, is_visible)
         VALUES (@id, @parentId, @name, @description, @colorHex, @sortOrder, @isActive,
                 @createdAt, @updatedAt, @imagePath, @icon, @isVisible)`,
      ).run({
        id: record.id,
        parentId: record.parentId,
        name: record.name,
        description: record.description,
        colorHex: record.colorHex,
        sortOrder: record.sortOrder,
        isActive: toSqliteBoolean(record.isActive),
        createdAt: record.createdAt,
        updatedAt: record.updatedAt,
        imagePath: record.imagePath,
        icon: record.icon,
        isVisible: toSqliteBoolean(record.isVisible),
      });
    },

    update(record: CategoryDto): void {
      prepared(
        getDb(),
        `UPDATE ${TABLES.CATEGORIES}
            SET parent_id = @parentId, name = @name, description = @description,
                color_hex = @colorHex, sort_order = @sortOrder, is_active = @isActive,
                updated_at = @updatedAt, image_path = @imagePath, icon = @icon,
                is_visible = @isVisible
          WHERE id = @id AND deleted_at IS NULL`,
      ).run({
        id: record.id,
        parentId: record.parentId,
        name: record.name,
        description: record.description,
        colorHex: record.colorHex,
        sortOrder: record.sortOrder,
        isActive: toSqliteBoolean(record.isActive),
        updatedAt: record.updatedAt,
        imagePath: record.imagePath,
        icon: record.icon,
        isVisible: toSqliteBoolean(record.isVisible),
      });
    },

    softDelete(id: string, deletedAt: string): void {
      prepared(
        getDb(),
        `UPDATE ${TABLES.CATEGORIES} SET deleted_at = ?, updated_at = ?
          WHERE id = ? AND deleted_at IS NULL`,
      ).run(deletedAt, deletedAt, id);
    },

    countLiveChildren(parentId: string): number {
      const row = prepared(
        getDb(),
        `SELECT count(*) AS n FROM ${TABLES.CATEGORIES}
          WHERE parent_id = ? AND deleted_at IS NULL`,
      ).get(parentId);
      return readScalarNumber(row);
    },

    nextSortOrder(): number {
      const row = prepared(
        getDb(),
        `SELECT coalesce(max(sort_order), -1) + 1 AS n FROM ${TABLES.CATEGORIES}`,
      ).get();
      return readScalarNumber(row);
    },
  };
}

export function createMenuItemSqliteRepository(getDb: DatabaseAccessor): MenuItemRepository {
  function mapRow(row: unknown, currency: CurrencyCode): MenuItem {
    return toMenuItem(parseRow(menuItemRowSchema, row, TABLES.MENU_ITEMS), currency);
  }

  return {
    findAllLive(currency: CurrencyCode): readonly MenuItem[] {
      const rows = prepared(
        getDb(),
        `SELECT ${MENU_ITEM_COLUMNS} FROM ${TABLES.MENU_ITEMS}
          WHERE deleted_at IS NULL ORDER BY sort_order, name`,
      ).all();
      return parseRows(menuItemRowSchema, rows, TABLES.MENU_ITEMS).map((row) =>
        toMenuItem(row, currency),
      );
    },

    findById(id: string, currency: CurrencyCode): MenuItem | null {
      const row = prepared(
        getDb(),
        `SELECT ${MENU_ITEM_COLUMNS} FROM ${TABLES.MENU_ITEMS}
          WHERE id = ? AND deleted_at IS NULL`,
      ).get(id);
      return row === undefined ? null : mapRow(row, currency);
    },

    findBySku(sku: string, currency: CurrencyCode): MenuItem | null {
      const row = prepared(
        getDb(),
        `SELECT ${MENU_ITEM_COLUMNS} FROM ${TABLES.MENU_ITEMS}
          WHERE sku = ? AND deleted_at IS NULL`,
      ).get(sku);
      return row === undefined ? null : mapRow(row, currency);
    },

    countLiveByCategory(categoryId: string): number {
      const row = prepared(
        getDb(),
        `SELECT count(*) AS n FROM ${TABLES.MENU_ITEMS}
          WHERE category_id = ? AND deleted_at IS NULL`,
      ).get(categoryId);
      return readScalarNumber(row);
    },

    insert(record: MenuItemDto): void {
      prepared(
        getDb(),
        `INSERT INTO ${TABLES.MENU_ITEMS}
           (id, category_id, tax_setting_id, sku, name, description, price_minor,
            unit_of_measure, is_sold_by_weight, is_available, is_active,
            preparation_seconds, sort_order, color_hex, created_at, updated_at,
            barcode, cost_price_minor, image_path, is_featured, size, kitchen_printer_id)
         VALUES (@id, @categoryId, @taxSettingId, @sku, @name, @description, @priceMinor,
                 @unitOfMeasure, @isSoldByWeight, @isAvailable, @isActive,
                 @preparationSeconds, @sortOrder, @colorHex, @createdAt, @updatedAt,
                 @barcode, @costPriceMinor, @imagePath, @isFeatured, @size, @kitchenPrinterId)`,
      ).run(toMenuItemParameters(record));
    },

    update(record: MenuItemDto): void {
      prepared(
        getDb(),
        `UPDATE ${TABLES.MENU_ITEMS}
            SET category_id = @categoryId, tax_setting_id = @taxSettingId, sku = @sku,
                name = @name, description = @description, price_minor = @priceMinor,
                unit_of_measure = @unitOfMeasure, is_sold_by_weight = @isSoldByWeight,
                is_available = @isAvailable, is_active = @isActive,
                preparation_seconds = @preparationSeconds, sort_order = @sortOrder,
                color_hex = @colorHex, updated_at = @updatedAt, barcode = @barcode,
                cost_price_minor = @costPriceMinor, image_path = @imagePath,
                is_featured = @isFeatured, size = @size, kitchen_printer_id = @kitchenPrinterId
          WHERE id = @id AND deleted_at IS NULL`,
      ).run(toMenuItemParameters(record));
    },

    setAvailability(id: string, isAvailable: boolean, updatedAt: string): void {
      prepared(
        getDb(),
        `UPDATE ${TABLES.MENU_ITEMS} SET is_available = ?, updated_at = ?
          WHERE id = ? AND deleted_at IS NULL`,
      ).run(toSqliteBoolean(isAvailable), updatedAt, id);
    },

    softDelete(id: string, deletedAt: string): void {
      prepared(
        getDb(),
        `UPDATE ${TABLES.MENU_ITEMS} SET deleted_at = ?, updated_at = ?
          WHERE id = ? AND deleted_at IS NULL`,
      ).run(deletedAt, deletedAt, id);
    },

    nextSortOrder(categoryId: string): number {
      const row = prepared(
        getDb(),
        `SELECT coalesce(max(sort_order), -1) + 1 AS n FROM ${TABLES.MENU_ITEMS}
          WHERE category_id = ?`,
      ).get(categoryId);
      return readScalarNumber(row);
    },
  };
}

function toMenuItemParameters(record: MenuItemDto): Record<string, string | number | null> {
  return {
    id: record.id,
    categoryId: record.categoryId,
    taxSettingId: record.taxSettingId,
    sku: record.sku,
    name: record.name,
    description: record.description,
    priceMinor: record.price.amountMinor,
    unitOfMeasure: record.unitOfMeasure,
    isSoldByWeight: toSqliteBoolean(record.isSoldByWeight),
    isAvailable: toSqliteBoolean(record.isAvailable),
    isActive: toSqliteBoolean(record.isActive),
    preparationSeconds: record.preparationSeconds,
    sortOrder: record.sortOrder,
    colorHex: record.colorHex,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
    barcode: record.barcode,
    costPriceMinor: record.costPriceMinor,
    imagePath: record.imagePath,
    isFeatured: toSqliteBoolean(record.isFeatured),
    size: record.size,
    kitchenPrinterId: record.kitchenPrinterId,
  };
}
