import type { CategoryDto, CurrencyCode, MenuItemDto } from '@rms/shared-types';

import type { Category } from '@/domain/menu/category';
import type { MenuItem } from '@/domain/menu/menu-item';

/**
 * Persistence ports for the menu.
 *
 * Rules inherited from Sprint 1's `repositories/README.md`:
 *
 * 1. Interfaces only. Implementations live in `src/database/repositories/`.
 * 2. Domain vocabulary, never SQL. A method that takes a query string has
 *    leaked the adapter.
 * 3. No transaction control. A repository participates in a transaction the
 *    service opened; `withTransaction` lives in `services/sqlite/`.
 * 4. Returns domain objects, not rows. Mapping is the adapter's job.
 * 5. **Synchronous.** The whole database stack is. An `async` repository over
 *    the single shared connection allows one handler's `await` to interleave
 *    another handler's write into its open transaction, which a later rollback
 *    then erases.
 *
 * `*Dto` is reused as the persistable record shape rather than duplicated as a
 * near-identical `*Record` — the DTO is the data, the domain class is the
 * behaviour, and a third shape would only rot.
 */
export interface CategoryRepository {
  /** Every category that has not been soft-deleted, in display order. */
  findAllLive(): readonly Category[];
  findById(id: string): Category | null;
  insert(record: CategoryDto): void;
  update(record: CategoryDto): void;
  softDelete(id: string, deletedAt: string): void;
  /** Live sub-categories, used to block deleting a parent that still has them. */
  countLiveChildren(parentId: string): number;
  nextSortOrder(): number;
}

/**
 * Reads take the installation currency explicitly.
 *
 * `price_minor` is a bare integer; interpreting it needs a currency, and the
 * currency deliberately is not a column on `menu_items` (a per-row code without
 * its exponent cannot interpret a minor-unit integer, and one that disagrees
 * with the settings row is a silent 100x error). Passing it in keeps the data
 * flow explicit rather than hiding a settings dependency inside the adapter.
 */
export interface MenuItemRepository {
  findAllLive(currency: CurrencyCode): readonly MenuItem[];
  findById(id: string, currency: CurrencyCode): MenuItem | null;
  findBySku(sku: string, currency: CurrencyCode): MenuItem | null;
  /** Live items in a category. Blocks deleting a category that still has them. */
  countLiveByCategory(categoryId: string): number;
  insert(record: MenuItemDto): void;
  update(record: MenuItemDto): void;
  setAvailability(id: string, isAvailable: boolean, updatedAt: string): void;
  softDelete(id: string, deletedAt: string): void;
  nextSortOrder(categoryId: string): number;
}
