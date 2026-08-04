import { APP_ERROR_CODES, type CategoryDto } from '@rms/shared-types';
import { AppError } from '@rms/shared-utils';

interface CategoryState {
  readonly id: string;
  readonly parentId: string | null;
  readonly name: string;
  readonly description: string | null;
  readonly colorHex: string | null;
  readonly sortOrder: number;
  readonly isActive: boolean;
  readonly createdAt: string;
  readonly updatedAt: string;
}

const MAX_NAME_LENGTH = 80;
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

  public static create(state: CategoryState): Category {
    Category.assertValidName(state.name);
    Category.assertValidColor(state.colorHex);
    if (state.parentId !== null && state.parentId === state.id) {
      throw new AppError(APP_ERROR_CODES.MENU_INVALID, 'A category cannot be its own parent.');
    }
    return new Category(state);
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
  public get sortOrder(): number {
    return this.#state.sortOrder;
  }
  public get isActive(): boolean {
    return this.#state.isActive;
  }

  public isRoot(): boolean {
    return this.#state.parentId === null;
  }

  public toDto(): CategoryDto {
    return { ...this.#state };
  }
}
