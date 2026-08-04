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
  readonly name: string;
  readonly description: string | null;
  readonly price: Money;
  readonly taxSettingId: string | null;
  readonly unitOfMeasure: UnitOfMeasure;
  readonly isSoldByWeight: boolean;
  readonly isAvailable: boolean;
  readonly isActive: boolean;
  readonly preparationSeconds: number | null;
  readonly sortOrder: number;
  readonly colorHex: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

const MAX_NAME_LENGTH = 120;

/** Quantities are integers scaled by this factor. 500 milli-units = 0.5. */
export const QUANTITY_SCALE = 1000;

export class MenuItem {
  #state: MenuItemState;

  private constructor(state: MenuItemState) {
    this.#state = state;
  }

  public static create(state: MenuItemState): MenuItem {
    MenuItem.assertValidName(state.name);
    if (state.price.isNegative()) {
      throw new AppError(APP_ERROR_CODES.MENU_INVALID, 'A menu item price cannot be negative.');
    }
    if (state.isSoldByWeight && state.unitOfMeasure === UNITS_OF_MEASURE.EACH) {
      throw new AppError(
        APP_ERROR_CODES.MENU_INVALID,
        'An item sold by weight must use a weight or volume unit of measure.',
      );
    }
    return new MenuItem(state);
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

  public get id(): string {
    return this.#state.id;
  }
  public get categoryId(): string {
    return this.#state.categoryId;
  }
  public get sku(): string | null {
    return this.#state.sku;
  }
  public get name(): string {
    return this.#state.name;
  }
  public get price(): Money {
    return this.#state.price;
  }
  public get taxSettingId(): string | null {
    return this.#state.taxSettingId;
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

  public toDto(): MenuItemDto {
    const { price, ...rest } = this.#state;
    return { ...rest, price: price.toDto() };
  }
}
