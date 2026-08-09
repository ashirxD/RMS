import { APP_ERROR_CODES, type CategoryDto } from '@rms/shared-types';
import { AppError } from '@rms/shared-utils';

interface CategoryState {
  readonly id: string;
  readonly parentId: string | null;
  readonly name: string;
  readonly description: string | null;
  readonly colorHex: string | null;
  readonly imagePath: string | null;
  /** A short emoji, e.g. `"🍔"` — not an icon-library class name. */
  readonly icon: string | null;
  readonly sortOrder: number;
  readonly isActive: boolean;
  /** Show this on the till's grid right now. Distinct from `isActive`. */
  readonly isVisible: boolean;
  readonly createdAt: string;
  readonly updatedAt: string;
}

/**
 * Sprint 3A fields default rather than being required, so every call site
 * written before this sprint — `MenuService.createCategory` builds a fresh
 * literal with no knowledge of these fields — keeps compiling unchanged.
 */
type CategoryFactoryState = Omit<CategoryState, 'imagePath' | 'icon' | 'isVisible'> &
  Partial<Pick<CategoryState, 'imagePath' | 'icon' | 'isVisible'>>;

const MAX_NAME_LENGTH = 80;
const MAX_ICON_LENGTH = 16;
const MAX_IMAGE_PATH_LENGTH = 500;
const COLOR_PATTERN = /^#[0-9a-fA-F]{6}$/;

/**
 * A menu grouping.
 *
 * State lives in a `#private` field so the class is structurally incompatible
 * with `CategoryDto`. Returning a domain object where a DTO is declared would
 * otherwise compile, cross IPC, and arrive in the renderer with its prototype
 * silently stripped.
 */
export class Category {
  #state: CategoryState;

  private constructor(state: CategoryState) {
    this.#state = state;
  }

  public static create(state: CategoryFactoryState): Category {
    Category.assertValidName(state.name);
    Category.assertValidColor(state.colorHex);
    Category.assertValidIcon(state.icon ?? null);
    Category.assertValidImagePath(state.imagePath ?? null);
    Category.assertValidSortOrder(state.sortOrder);
    if (state.parentId !== null && state.parentId === state.id) {
      throw new AppError(APP_ERROR_CODES.MENU_INVALID, 'A category cannot be its own parent.');
    }
    return new Category({
      ...state,
      imagePath: state.imagePath ?? null,
      icon: state.icon ?? null,
      isVisible: state.isVisible ?? true,
    });
  }

  public static assertValidName(name: string): void {
    const trimmed = name.trim();
    if (trimmed.length === 0 || trimmed.length > MAX_NAME_LENGTH) {
      throw new AppError(
        APP_ERROR_CODES.MENU_INVALID,
        `A category name must be between 1 and ${String(MAX_NAME_LENGTH)} characters.`,
      );
    }
  }

  public static assertValidColor(colorHex: string | null): void {
    if (colorHex !== null && !COLOR_PATTERN.test(colorHex)) {
      throw new AppError(APP_ERROR_CODES.MENU_INVALID, 'A colour must be in #RRGGBB form.');
    }
  }

  public static assertValidIcon(icon: string | null): void {
    if (icon !== null && (icon.length === 0 || icon.length > MAX_ICON_LENGTH)) {
      throw new AppError(
        APP_ERROR_CODES.MENU_INVALID,
        'A category icon must be a single short symbol.',
      );
    }
  }

  public static assertValidImagePath(imagePath: string | null): void {
    if (imagePath === null) {
      return;
    }
    const trimmed = imagePath.trim();
    if (trimmed.length === 0 || trimmed.length > MAX_IMAGE_PATH_LENGTH) {
      throw new AppError(APP_ERROR_CODES.MENU_INVALID, 'That category image is not valid.');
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

  public get id(): string {
    return this.#state.id;
  }
  public get parentId(): string | null {
    return this.#state.parentId;
  }
  public get name(): string {
    return this.#state.name;
  }
  public get description(): string | null {
    return this.#state.description;
  }
  public get colorHex(): string | null {
    return this.#state.colorHex;
  }
  public get imagePath(): string | null {
    return this.#state.imagePath;
  }
  public get icon(): string | null {
    return this.#state.icon;
  }
  public get sortOrder(): number {
    return this.#state.sortOrder;
  }
  public get isActive(): boolean {
    return this.#state.isActive;
  }
  public get isVisible(): boolean {
    return this.#state.isVisible;
  }

  public isRoot(): boolean {
    return this.#state.parentId === null;
  }

  public activate(updatedAt: string): Category {
    return new Category({ ...this.#state, isActive: true, updatedAt });
  }

  public deactivate(updatedAt: string): Category {
    return new Category({ ...this.#state, isActive: false, updatedAt });
  }

  /** Show this category on the till's grid again, without touching `isActive`. */
  public show(updatedAt: string): Category {
    return new Category({ ...this.#state, isVisible: true, updatedAt });
  }

  /** Temporarily hide this category from the till's grid, without deactivating it. */
  public hide(updatedAt: string): Category {
    return new Category({ ...this.#state, isVisible: false, updatedAt });
  }

  public toDto(): CategoryDto {
    return { ...this.#state };
  }
}
