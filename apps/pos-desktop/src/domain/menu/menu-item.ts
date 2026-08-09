import {
  APP_ERROR_CODES,
  UNITS_OF_MEASURE,
  type MenuItemDto,
  type UnitOfMeasure,
} from '@rms/shared-types';
import { AppError } from '@rms/shared-utils';

import type { Money } from '../money/money';
import { ROUNDING_MODES, type RoundingMode } from '../money/rounding';

interface MenuItemState {
  readonly id: string;
  readonly categoryId: string;
  readonly sku: string | null;
  /** A scanned barcode. Distinct from `sku`, a business-assigned code. */
  readonly barcode: string | null;
  readonly name: string;
  readonly description: string | null;
  readonly price: Money;
  /**
   * What this item costs to make, in minor units. Never read into pricing or
   * tax — kept as a plain integer, not `Money`, so it round-trips through
   * `toDto()`/`create()` without a currency dependency of its own.
   */
  readonly costPriceMinor: number | null;
  readonly taxSettingId: string | null;
  /** Which physical kitchen printer this item's tickets route to. */
  readonly kitchenPrinterId: string | null;
  readonly unitOfMeasure: UnitOfMeasure;
  readonly isSoldByWeight: boolean;
  readonly isAvailable: boolean;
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

/**
 * Sprint 3A fields default rather than being required, so every call site
 * written before this sprint — `MenuService.createItem` builds a fresh
 * literal with no knowledge of these fields — keeps compiling unchanged.
 */
type MenuItemFactoryState = Omit<
  MenuItemState,
  'barcode' | 'costPriceMinor' | 'kitchenPrinterId' | 'isFeatured' | 'imagePath' | 'size'
> &
  Partial<
    Pick<
      MenuItemState,
      'barcode' | 'costPriceMinor' | 'kitchenPrinterId' | 'isFeatured' | 'imagePath' | 'size'
    >
  >;

const MAX_NAME_LENGTH = 120;

/** Real barcode formats vary in length (EAN-8 to Code128); this only rejects blanks. */
const MIN_BARCODE_LENGTH = 1;
const MAX_BARCODE_LENGTH = 64;

/** Quantities are integers scaled by this factor. 500 milli-units = 0.5. */
export const QUANTITY_SCALE = 1000;

export class MenuItem {
  #state: MenuItemState;

  private constructor(state: MenuItemState) {
    this.#state = state;
  }

  public static create(state: MenuItemFactoryState): MenuItem {
    MenuItem.assertValidName(state.name);
    if (state.price.isNegative()) {
      throw new AppError(APP_ERROR_CODES.MENU_INVALID, 'A menu item price cannot be negative.');
    }
    const costPriceMinor = state.costPriceMinor ?? null;
    if (costPriceMinor !== null && (!Number.isSafeInteger(costPriceMinor) || costPriceMinor < 0)) {
      throw new AppError(
        APP_ERROR_CODES.MENU_INVALID,
        'A menu item cost price cannot be negative.',
      );
    }
    if (state.isSoldByWeight && state.unitOfMeasure === UNITS_OF_MEASURE.EACH) {
      throw new AppError(
        APP_ERROR_CODES.MENU_INVALID,
        'An item sold by weight must use a weight or volume unit of measure.',
      );
    }
    const barcode = state.barcode ?? null;
    const kitchenPrinterId = state.kitchenPrinterId ?? null;
    MenuItem.assertValidBarcode(barcode);
    MenuItem.assertValidPreparationSeconds(state.preparationSeconds);
    MenuItem.assertValidSortOrder(state.sortOrder);
    MenuItem.assertValidKitchenPrinterId(kitchenPrinterId);
    return new MenuItem({
      ...state,
      barcode,
      costPriceMinor,
      kitchenPrinterId,
      isFeatured: state.isFeatured ?? false,
      imagePath: state.imagePath ?? null,
      size: state.size ?? null,
    });
  }

  public static assertValidName(name: string): void {
    const trimmed = name.trim();
    if (trimmed.length === 0 || trimmed.length > MAX_NAME_LENGTH) {
      throw new AppError(
        APP_ERROR_CODES.MENU_INVALID,
        `An item name must be between 1 and ${String(MAX_NAME_LENGTH)} characters.`,
      );
    }
  }

  public static assertValidBarcode(barcode: string | null): void {
    if (barcode === null) {
      return;
    }
    const trimmed = barcode.trim();
    if (trimmed.length < MIN_BARCODE_LENGTH || trimmed.length > MAX_BARCODE_LENGTH) {
      throw new AppError(APP_ERROR_CODES.MENU_INVALID, 'That barcode is not valid.');
    }
  }

  public static assertValidPreparationSeconds(preparationSeconds: number | null): void {
    if (
      preparationSeconds !== null &&
      (!Number.isSafeInteger(preparationSeconds) || preparationSeconds < 0)
    ) {
      throw new AppError(
        APP_ERROR_CODES.MENU_INVALID,
        'Preparation time must be a whole number of seconds, zero or more.',
      );
    }
  }

  public static assertValidSortOrder(sortOrder: number): void {
    if (!Number.isSafeInteger(sortOrder) || sortOrder < 0) {
      throw new AppError(
        APP_ERROR_CODES.MENU_INVALID,
        'Display order must be a whole number of zero or more.',
      );
    }
  }

  /**
   * Shape only — a printer with this id may not exist, or may not have
   * `role: 'kitchen'`. Confirming that needs the printer repository, which
   * the domain layer never touches; that check belongs to whichever service
   * creates or updates a menu item, mirroring how `taxSettingId` is verified
   * today.
   */
  public static assertValidKitchenPrinterId(kitchenPrinterId: string | null): void {
    if (kitchenPrinterId !== null && kitchenPrinterId.trim().length === 0) {
      throw new AppError(APP_ERROR_CODES.MENU_INVALID, 'That kitchen printer is not valid.');
    }
  }

  public get id(): string {
    return this.#state.id;
  }
  public get categoryId(): string {
    return this.#state.categoryId;
  }
  public get sku(): string | null {
    return this.#state.sku;
  }
  public get barcode(): string | null {
    return this.#state.barcode;
  }
  public get name(): string {
    return this.#state.name;
  }
  public get price(): Money {
    return this.#state.price;
  }
  public get costPriceMinor(): number | null {
    return this.#state.costPriceMinor;
  }
  public get taxSettingId(): string | null {
    return this.#state.taxSettingId;
  }
  public get kitchenPrinterId(): string | null {
    return this.#state.kitchenPrinterId;
  }
  public get unitOfMeasure(): UnitOfMeasure {
    return this.#state.unitOfMeasure;
  }
  public get isSoldByWeight(): boolean {
    return this.#state.isSoldByWeight;
  }
  public get isAvailable(): boolean {
    return this.#state.isAvailable;
  }
  public get isActive(): boolean {
    return this.#state.isActive;
  }
  public get isFeatured(): boolean {
    return this.#state.isFeatured;
  }
  public get sortOrder(): number {
    return this.#state.sortOrder;
  }

  /** On the menu today: present, and not 86'd. */
  public isOrderable(): boolean {
    return this.#state.isActive && this.#state.isAvailable;
  }

  /**
   * Line price for a quantity expressed in scaled integer units.
   *
   * `2` whole units is `2 * QUANTITY_SCALE`. A weighed 0.5 kg is
   * `500`. Routing both through the same exact path keeps a float out of the
   * pricing calculation entirely.
   */
  public priceFor(quantityScaled: number, mode: RoundingMode = ROUNDING_MODES.HALF_UP): Money {
    if (!Number.isSafeInteger(quantityScaled) || quantityScaled < 0) {
      throw new AppError(
        APP_ERROR_CODES.MENU_INVALID,
        'A quantity must be a whole number of scaled units, zero or more.',
      );
    }
    return this.#state.price.scaleBy(quantityScaled, QUANTITY_SCALE, mode);
  }

  public withAvailability(isAvailable: boolean, updatedAt: string): MenuItem {
    return new MenuItem({ ...this.#state, isAvailable, updatedAt });
  }

  public withFeatured(isFeatured: boolean, updatedAt: string): MenuItem {
    return new MenuItem({ ...this.#state, isFeatured, updatedAt });
  }

  public toDto(): MenuItemDto {
    const { price, ...rest } = this.#state;
    return { ...rest, price: price.toDto() };
  }
}
