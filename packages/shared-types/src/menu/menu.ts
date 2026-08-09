import type { MoneyDto } from '../money/money';

/**
 * How a menu item is sold.
 *
 * `each` is a countable unit. The weight/volume units exist because delis,
 * buffets-by-weight and coffee-bean sales price a fractional quantity, which a
 * quantity-as-integer model cannot express.
 */
export const UNITS_OF_MEASURE = {
  EACH: 'each',
  GRAM: 'gram',
  KILOGRAM: 'kilogram',
  MILLILITRE: 'millilitre',
  LITRE: 'litre',
} as const;

export type UnitOfMeasure = (typeof UNITS_OF_MEASURE)[keyof typeof UNITS_OF_MEASURE];

export interface CategoryDto {
  readonly id: string;
  readonly parentId: string | null;
  readonly name: string;
  readonly description: string | null;
  /** `#RRGGBB`, used for the touch-grid button. */
  readonly colorHex: string | null;
  readonly sortOrder: number;
  readonly isActive: boolean;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly imagePath: string | null;
  /** A short emoji, e.g. `"🍔"` — not an icon-library class name. */
  readonly icon: string | null;
  /**
   * Show this on the till's grid right now. Distinct from `isActive`: that is
   * the admin lifecycle flag, this is a temporary, reversible hide.
   */
  readonly isVisible: boolean;
}

export interface MenuItemDto {
  readonly id: string;
  readonly categoryId: string;
  readonly sku: string | null;
  /** A scanned barcode. Distinct from `sku`, a business-assigned code. */
  readonly barcode: string | null;
  readonly name: string;
  readonly description: string | null;
  readonly price: MoneyDto;
  /**
   * What this item costs to make, in minor units, for a future margin/CGS
   * report. Never read into any pricing or tax calculation. `null` — not
   * every restaurant tracks food cost.
   */
  readonly costPriceMinor: number | null;
  /** Which tax rate applies. References the immutable tax setting id. */
  readonly taxSettingId: string | null;
  /** Which physical kitchen printer this item's tickets route to. */
  readonly kitchenPrinterId: string | null;
  readonly unitOfMeasure: UnitOfMeasure;
  /**
   * True when the price is per unit-of-measure rather than per item, so the
   * till must prompt for a weight. Kept separate from `unitOfMeasure` because
   * an item can be sold `each` while still being weighed for information.
   */
  readonly isSoldByWeight: boolean;
  /** "86'd" — temporarily out of stock today. */
  readonly isAvailable: boolean;
  /** On the menu at all. Distinct from availability. */
  readonly isActive: boolean;
  readonly isFeatured: boolean;
  readonly preparationSeconds: number | null;
  readonly sortOrder: number;
  readonly colorHex: string | null;
  readonly imagePath: string | null;
  readonly size: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

/** A category together with the items that belong to it, ready for the grid. */
export interface MenuDto {
  readonly categories: readonly CategoryDto[];
  readonly items: readonly MenuItemDto[];
}

/**
 * Optional fields spell `| undefined` explicitly.
 *
 * Under `exactOptionalPropertyTypes`, `sku?: string | null` means "absent, or a
 * string, or null" — but *not* "explicitly undefined". A Zod `.optional()`
 * produces exactly that third case, so omitting `| undefined` makes every
 * validated payload unassignable to its own contract type.
 */
export interface CreateMenuItemInput {
  readonly categoryId: string;
  readonly name: string;
  readonly priceMinor: number;
  readonly sku?: string | null | undefined;
  readonly description?: string | null | undefined;
  readonly taxSettingId?: string | null | undefined;
  readonly unitOfMeasure?: UnitOfMeasure | undefined;
  readonly isSoldByWeight?: boolean | undefined;
  readonly preparationSeconds?: number | null | undefined;
  readonly sortOrder?: number | undefined;
  readonly colorHex?: string | null | undefined;
  /* --- Sprint 3A additions (all optional, defaulted by the domain) -------- */
  readonly barcode?: string | null | undefined;
  readonly costPriceMinor?: number | null | undefined;
  readonly imagePath?: string | null | undefined;
  readonly isFeatured?: boolean | undefined;
  readonly size?: string | null | undefined;
  /** References `printers.id`; the service checks it exists and has role `kitchen`. */
  readonly kitchenPrinterId?: string | null | undefined;
}

export interface UpdateMenuItemInput extends CreateMenuItemInput {
  readonly id: string;
  readonly isAvailable: boolean;
  readonly isActive: boolean;
}

export interface CreateCategoryInput {
  readonly name: string;
  readonly parentId?: string | null | undefined;
  readonly description?: string | null | undefined;
  readonly colorHex?: string | null | undefined;
  readonly sortOrder?: number | undefined;
  /* --- Sprint 3A additions (all optional, defaulted by the domain) -------- */
  readonly imagePath?: string | null | undefined;
  /** A short emoji, e.g. `"🍔"`. */
  readonly icon?: string | null | undefined;
  readonly isVisible?: boolean | undefined;
}

export interface UpdateCategoryInput extends CreateCategoryInput {
  readonly id: string;
  readonly isActive: boolean;
}

export interface SetItemAvailabilityInput {
  readonly id: string;
  readonly isAvailable: boolean;
}
